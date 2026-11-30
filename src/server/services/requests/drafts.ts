import "server-only";
import { fieldErrors } from "@/lib/validation/auth";
import { draftSchema } from "@/lib/validation/requests";
import type { Actor } from "@/server/authz/scope";
import { db } from "@/server/db";
import { assertCan, fieldRefusal, refuse, type Result } from "@/server/services/admin/common";
import { audit } from "@/server/services/audit";
import { getStorage } from "@/server/storage/storage";
import { riyadhDateString } from "@/lib/working-days";
import { requestRef, statusMap } from "./common";

// Drafts (Phase 3): an officer creates a draft by choosing the track and the request type (D-123),
// saves and resumes it, and may delete it while it has never been submitted (D-073). The association
// chooses the programme of its track and one or more of its initiatives again (D-151); the supervisor
// may still change them in review. Returned requests are edited through the same save.

export const REQUEST_MSG = {
  notFound: "الطلب غير موجود.",
  notEditable: "لا يمكن تعديل الطلب في حالته الحالية.",
  associationInactive: "حساب الجمعية غير نشط، فلا يمكن إنشاء طلبات أو تعديلها.",
  trackMissing: "اختاروا المسار المستهدف.",
  trackUnavailable: "المسار المختار غير متاح حاليًا.",
  requestTypeMissing: "اختاروا نوع الطلب.",
  requestTypeUnavailable: "نوع الطلب المختار غير متاح حاليًا.",
  programUnavailable: "البرنامج المختار غير متاح حاليًا.",
  programOutsideTrack: "البرنامج المختار ليس من برامج المسار المستهدف.",
  initiativesUnavailable: "بعض المبادرات المختارة غير متاحة أو ليست من البرنامج المختار.",
  notDiscardable: "لا تُحذف إلا المسودات التي لم تُقدَّم قط.",
} as const;

async function activeAssociation(actor: Actor): Promise<boolean> {
  if (!actor.associationId) return false;
  const association = await db.association.findUnique({ where: { id: actor.associationId }, select: { isActive: true } });
  return Boolean(association?.isActive);
}

const availableTrackWhere = { archivedAt: null };
const availableRequestTypeWhere = { archivedAt: null, isActive: true };
const availableProgramWhere = { archivedAt: null, isActive: true };
const availableInitiativeWhere = { archivedAt: null, isActive: true };

/**
 * What a request is placed under (D-123, D-151): the tracks with the programmes each covers, the
 * programmes with their goals (from «ملامح الاستراتيجية») and initiatives, and the request types.
 */
export async function newRequestOptions(actor: Actor) {
  assertCan(actor, "requests.create");
  const [tracks, programs, requestTypes, associationActive] = await Promise.all([
    db.track.findMany({
      where: availableTrackWhere,
      orderBy: [{ sortOrder: "asc" }, { number: "asc" }],
      select: { id: true, number: true, name: true, description: true, programs: { select: { programId: true } } },
    }),
    db.program.findMany({
      where: { ...availableProgramWhere, initiatives: { some: availableInitiativeWhere } },
      orderBy: [{ sortOrder: "asc" }, { number: "asc" }],
      select: {
        id: true,
        number: true,
        name: true,
        description: true,
        goals: { where: { archivedAt: null }, orderBy: { number: "asc" }, select: { id: true, number: true, text: true } },
        initiatives: { where: availableInitiativeWhere, orderBy: { number: "asc" }, select: { id: true, number: true, name: true } },
      },
    }),
    db.requestType.findMany({ where: availableRequestTypeWhere, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, description: true, requiresDetail: true } }),
    activeAssociation(actor),
  ]);
  return {
    tracks: tracks.map(({ programs: links, ...t }) => ({ ...t, programIds: links.map((l) => l.programId) })),
    programs,
    requestTypes,
    associationActive,
  };
}

/**
 * Checks the programmes and initiatives against the track (D-151, 2026-11-12); null when they fit.
 * Every programme must be of the track, every initiative of one of them. Initiatives and programmes
 * already on the request may stay when archived since; new ones must be available.
 */
async function checkScope(trackId: string, programIds: string[], initiativeIds: string[], keptPrograms: string[], kept: string[]) {
  const freshPrograms = programIds.filter((p) => !keptPrograms.includes(p));
  const programs = await db.program.findMany({
    where: { id: { in: programIds } },
    select: { id: true, isActive: true, archivedAt: true, tracks: { where: { trackId }, select: { trackId: true } } },
  });
  if (programs.length !== programIds.length) return fieldRefusal("programId", REQUEST_MSG.programUnavailable);
  if (programs.some((p) => freshPrograms.includes(p.id) && (!p.isActive || p.archivedAt))) return fieldRefusal("programId", REQUEST_MSG.programUnavailable);
  if (trackId && programs.some((p) => p.tracks.length === 0)) return fieldRefusal("programId", REQUEST_MSG.programOutsideTrack);
  const fresh = initiativeIds.filter((i) => !kept.includes(i));
  const old = initiativeIds.filter((i) => kept.includes(i));
  const [freshFound, oldFound] = await Promise.all([
    fresh.length ? db.initiative.count({ where: { id: { in: fresh }, programId: { in: programIds }, ...availableInitiativeWhere } }) : 0,
    old.length ? db.initiative.count({ where: { id: { in: old }, programId: { in: programIds } } }) : 0,
  ]);
  if (freshFound !== fresh.length || oldFound !== old.length) return fieldRefusal("initiativeIds", REQUEST_MSG.initiativesUnavailable);
  return null;
}

/** The request's programmes as stored: the main one, then those of its initiatives in order. */
async function storedProgramIds(programId: string | null, initiativeIds: string[]): Promise<string[]> {
  const rows = initiativeIds.length ? await db.initiative.findMany({ where: { id: { in: initiativeIds } }, select: { id: true, programId: true } }) : [];
  const ids = programId ? [programId] : [];
  for (const iid of initiativeIds) {
    const pid = rows.find((r) => r.id === iid)?.programId;
    if (pid && !ids.includes(pid)) ids.push(pid);
  }
  return ids;
}

/** Checks a track and request type choice; null when both are available. */
async function checkChoice(input: { trackId: string; requestTypeId: string }) {
  if (!input.trackId) return fieldRefusal("trackId", REQUEST_MSG.trackMissing);
  if (!input.requestTypeId) return fieldRefusal("requestTypeId", REQUEST_MSG.requestTypeMissing);
  if (!(await db.track.count({ where: { id: input.trackId, ...availableTrackWhere } }))) return fieldRefusal("trackId", REQUEST_MSG.trackUnavailable);
  if (!(await db.requestType.count({ where: { id: input.requestTypeId, ...availableRequestTypeWhere } }))) return fieldRefusal("requestTypeId", REQUEST_MSG.requestTypeUnavailable);
  return null;
}

/** The name is optional here: the association writes it on the next step (D-123). */
export async function createDraft(actor: Actor, input: { trackId: string; requestTypeId: string; title?: string }): Promise<Result<{ id: string }>> {
  assertCan(actor, "requests.create");
  if (!actor.associationId || !(await activeAssociation(actor))) return refuse(REQUEST_MSG.associationInactive);
  const title = (input.title ?? "").trim();
  if (title.length > 200) return fieldRefusal("title", "اسم المشروع أطول من الحد المسموح به (٢٠٠ حرف).");
  const refused = await checkChoice(input);
  if (refused) return refused;
  const associationId = actor.associationId;

  return db.$transaction(async (tx) => {
    const statuses = await statusMap(tx);
    const request = await tx.request.create({
      data: { associationId, trackId: input.trackId, requestTypeId: input.requestTypeId, statusId: statuses.DRAFT.id, title, createdById: actor.id },
    });
    await tx.requestStatusHistory.create({ data: { requestId: request.id, fromStatusId: null, toStatusId: statuses.DRAFT.id, actorId: actor.id } });
    await audit(
      { actorId: actor.id, action: "request.created", entityType: "Request", entityId: request.id, after: { title, trackId: input.trackId, requestTypeId: input.requestTypeId } },
      tx,
    );
    return { ok: true, id: request.id };
  });
}

/** The officer's own request in an editable status (draft or returned), or null. */
export async function editableRequest(actor: Actor, id: string) {
  if (!actor.associationId) return null;
  const statuses = await statusMap();
  return db.request.findFirst({
    where: { id, associationId: actor.associationId, statusId: { in: [statuses.DRAFT.id, statuses.RETURNED.id] } },
    select: {
      id: true,
      referenceNo: true,
      title: true,
      statusId: true,
      trackId: true,
      requestTypeId: true,
      programId: true,
      assignedSupervisorId: true,
      initiatives: { orderBy: [{ sortOrder: "asc" }, { initiativeId: "asc" }], select: { initiativeId: true } },
    },
  });
}

const toDate = (value: string) => (value ? new Date(`${value}T00:00:00Z`) : null);

/** Saves the form (D-123, D-151): the track, the request type, the programme and initiatives and the general fields. */
export async function saveDraft(actor: Actor, id: string, raw: unknown): Promise<Result> {
  assertCan(actor, "requests.editDraft");
  // A single «programId» (callers from before several programmes, 2026-11-12) is a one-item list.
  const legacy = raw && typeof raw === "object" && "programId" in raw && !("programIds" in raw) ? (raw as { programId: unknown }).programId : undefined;
  const parsed = draftSchema.safeParse(typeof legacy === "string" ? { ...(raw as object), programIds: legacy ? [legacy] : [] } : raw);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (!(await activeAssociation(actor))) return refuse(REQUEST_MSG.associationInactive);
  const request = await editableRequest(actor, id);
  if (!request) return refuse(REQUEST_MSG.notEditable);
  // Empty keeps the current choice. A track or type archived since it was chosen may stay; a new
  // choice must be available.
  const trackId = input.trackId || request.trackId || "";
  const requestTypeId = input.requestTypeId || request.requestTypeId || "";
  if (trackId !== request.trackId || requestTypeId !== request.requestTypeId) {
    const refused = await checkChoice({ trackId, requestTypeId });
    if (refused) return refused;
  }
  // The programme and initiatives (D-151): left out keeps them, an empty programme clears them.
  // Several programmes may be chosen (2026-11-12): the first is stored as the main one, and each
  // other is the programme of one of the chosen initiatives.
  const keptIds = request.initiatives.map((l) => l.initiativeId);
  const keptPrograms = await storedProgramIds(request.programId, keptIds);
  const programIds = input.programIds === undefined ? keptPrograms : input.programIds;
  const programId = programIds[0] ?? null;
  const initiativeIds = input.programIds === undefined ? keptIds : programIds.length ? input.initiativeIds : [];
  const scopeChanged = programId !== request.programId || initiativeIds.join() !== keptIds.join();
  if (programIds.length && (scopeChanged || programIds.join() !== keptPrograms.join() || trackId !== request.trackId)) {
    const refused = await checkScope(trackId, programIds, initiativeIds, keptPrograms, keptIds);
    if (refused) return refused;
  }

  // The period is checked as it is typed (D-123): the start not before today (a start already
  // saved is left alone), the end not before the start.
  const stored = await db.request.findUnique({ where: { id }, select: { startDate: true } });
  const storedStart = stored?.startDate ? stored.startDate.toISOString().slice(0, 10) : "";
  if (input.startDate && input.startDate !== storedStart && input.startDate < riyadhDateString(new Date())) {
    return fieldRefusal("startDate", "تاريخ البداية يجب أن يكون اليوم أو بعده.");
  }
  if (input.startDate && input.endDate && input.endDate < input.startDate) return fieldRefusal("endDate", "تاريخ النهاية يجب ألا يسبق تاريخ البداية.");

  return db.$transaction(async (tx) => {
    const before = await tx.request.findFirst({ where: { id, statusId: request.statusId } });
    if (!before) return refuse(REQUEST_MSG.notEditable);
    const data = {
      trackId: trackId || null,
      requestTypeId: requestTypeId || null,
      requestTypeDetail: input.requestTypeDetail || null,
      programId,
      initiativeId: initiativeIds[0] ?? null,
      title: input.title,
      description: input.description || null,
      goals: input.goals || null,
      expectedBeneficiaries: input.expectedBeneficiaries || null,
      startDate: toDate(input.startDate),
      endDate: toDate(input.endDate),
      estimatedBudget: input.estimatedBudget,
      kpis: input.kpis || null,
      partners: input.partners || null,
    };
    await tx.request.update({ where: { id }, data });
    if (scopeChanged) {
      await tx.requestInitiative.deleteMany({ where: { requestId: id } });
      if (initiativeIds.length) await tx.requestInitiative.createMany({ data: initiativeIds.map((initiativeId, sortOrder) => ({ requestId: id, initiativeId, sortOrder })) });
    }
    const changed = [
      ...(scopeChanged ? (["programId", "initiativeIds"] as const) : []),
      ...(["trackId", "requestTypeId", "requestTypeDetail", "title", "description", "goals", "kpis", "partners", "expectedBeneficiaries", "estimatedBudget"] as const).filter((k) => (before[k] ?? "") !== (data[k] ?? "")),
      ...(["startDate", "endDate"] as const).filter((k) => (before[k]?.getTime() ?? null) !== (data[k]?.getTime() ?? null)),
    ];
    if (changed.length) {
      await audit({ actorId: actor.id, action: "request.saved", entityType: "Request", entityId: id, after: { ...requestRef({ referenceNo: before.referenceNo, title: data.title }), changed } }, tx);
    }
    return { ok: true };
  });
}

/** Deletes a draft that was never submitted, with its files (D-073). */
export async function discardDraft(actor: Actor, id: string): Promise<Result> {
  assertCan(actor, "requests.editDraft");
  if (!actor.associationId) return refuse(REQUEST_MSG.notFound);
  const associationId = actor.associationId;
  const keys: string[] = [];
  const result = await db.$transaction(async (tx) => {
    const statuses = await statusMap(tx);
    const request = await tx.request.findFirst({
      where: { id, associationId, referenceNo: null, statusId: statuses.DRAFT.id },
      include: {
        program: { select: { number: true, name: true } },
        initiative: { select: { number: true, name: true } },
        attachments: { include: { versions: { select: { storageKey: true, fileName: true, sha256: true, versionNo: true } } } },
      },
    });
    if (!request) return refuse(REQUEST_MSG.notDiscardable);
    const files = request.attachments.flatMap((a) => a.versions.map((v) => ({ fileName: v.fileName, sha256: v.sha256, version: v.versionNo })));
    keys.push(...request.attachments.flatMap((a) => a.versions.map((v) => v.storageKey)));
    await tx.attachment.updateMany({ where: { requestId: id }, data: { currentVersionId: null } });
    const deleted = await tx.request.deleteMany({ where: { id, referenceNo: null, statusId: statuses.DRAFT.id } });
    if (deleted.count !== 1) return refuse(REQUEST_MSG.notDiscardable);
    await audit(
      {
        actorId: actor.id,
        action: "request.draft_discarded",
        entityType: "Request",
        entityId: id,
        before: { title: request.title, program: request.program, initiative: request.initiative, files },
      },
      tx,
    );
    return { ok: true } as const;
  });
  if (result.ok) {
    const storage = getStorage();
    for (const key of keys) await storage.remove(key);
  }
  return result;
}
