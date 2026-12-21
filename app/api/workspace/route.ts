import { notifyJourney } from '../../../lib/journey-bridge';
import { guardOpenSchedules, transferCommands, transferCommand, expireTransfers } from '../../../lib/day-transfers';
import { scheduleCorrection } from '../../../lib/corrections';
import { approveDayStart, confirmDayPlan, trackPlanChanges, PLAN_START } from '../../../lib/day-plan';
import { productionStartBlock } from '../../../lib/production-day';
import { currentExecutionLogs, recordTimeAudit } from '../../../lib/execution-cycle';
import { approvedLogoAttachment, recordApprovedLogo, ApprovedLogoRequiredError } from '../../../lib/approved-logo-server';
import { renameProject } from '../../../lib/project-name';
import {
  needsNoteAcknowledgement,
  validateNoteConfirmation,
  recordNoteAcknowledgement,
  NoteAcknowledgementRequired,
} from '../../../lib/important-notes';
import { transitionCommand, transitionGuard } from '../../../lib/transition';
import { removePerson } from '../../../lib/team-management';
import { applyCommand, applyTrashCommand, applyUrgencyCommand, uid, isLeader, dateKey, type Command } from '../../../lib/model';
import { SUPPORT_COMMANDS, applyMoveCommand } from '../../../lib/movement';
import { readWorkspace as read, readWorkspaceVersion, syncCollaboratorsToWorkspace, writeWorkspace } from '../../../lib/workspace-store';
import { TEAM_COMMANDS, workspacePayload } from '../../../lib/leadership';
import { TRACKING_COMMANDS, applyTracking, reconcileTracking, annotateGap, activeDay } from '../../../lib/day-tracking';
import { completionAttachment, recordCompletionAttachment, AttachmentRequiredError } from '../../../lib/completion-attachments';
import { AuthError, hasPermission, isManager, requireAuth, type AuthUser } from '../../../lib/auth';
import { ensureClientDriveFolder } from '../../../lib/google-drive';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

function toPayload(current: Awaited<ReturnType<typeof read>>, user: AuthUser) {
  const manager = isManager(user);
  const base = workspacePayload(
    current,
    manager ? { token_hash: '', name: user.name, actor_id: user.id, expires_at: Date.now() + 86400000, revision: 1 } : null,
  );
  return {
    ...base,
    access: {
      leader: manager,
      name: user.name,
      role: user.role,
      expiresAt: Date.now() + 86400000,
      user,
    },
  };
}

export async function GET(request: Request) {
  try {
    const user = await requireAuth(request);
    const params = new URL(request.url).searchParams;
    const knownVersion = Number(params.get('v'));
    const knownRole = params.get('r');
    if (Number.isInteger(knownVersion) && knownVersion > 0 && (!knownRole || knownRole === user.role)) {
      const currentVersion = await readWorkspaceVersion();
      if (currentVersion === knownVersion) {
        return new Response(null, { status: 304, headers });
      }
    }
    const current = await read();
    const synced = isManager(user) ? await syncCollaboratorsToWorkspace(current) : current;
    return Response.json(toPayload(synced, user), { headers });
  } catch (e) {
    if (e instanceof AuthError) {
      return Response.json({ error: e.message }, { status: e.status, headers });
    }
    return Response.json({ error: 'Não foi possível carregar os projetos. Tente novamente.' }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403, headers });
  }
  try {
    const user = await requireAuth(request);
    const body = (await request.json()) as { version?: number; command?: Command };
    const current = await read();
    if (body.version !== current.version) {
      return Response.json(
        { error: 'O painel foi atualizado. Confira os dados e repita a ação.', ...toPayload(current, user) },
        { status: 409, headers },
      );
    }
    if (!body.command || typeof body.command.type !== 'string') {
      return Response.json({ error: 'Ação inválida.' }, { status: 400, headers });
    }
    const command = body.command;
    const management = !TEAM_COMMANDS.includes(command.type);
    const by = user.name;
    command.performedBy = by;

    if (['deleteCard', 'restoreCard'].includes(command.type)) {
      if (user.role !== 'ceo') {
        throw new AuthError('Apenas os líderes autorizados podem excluir ou restaurar cards.', 403);
      }
    } else if (['moveCard', 'confirmDayPlan', 'scheduleCorrection', 'reorderDay', ...SUPPORT_COMMANDS].includes(command.type)) {
      if (!hasPermission(user, 'can_move') && !hasPermission(user, 'can_edit')) {
        throw new AuthError('Sem permissão para mover ou planejar cards. Solicite ao CEO.', 403);
      }
    } else if (['create', 'projectContract', 'projectPackage'].includes(command.type)) {
      if (!hasPermission(user, 'can_manage_clients') && !hasPermission(user, 'can_edit')) {
        throw new AuthError('Sem permissão para gerenciar clientes e projetos. Solicite ao CEO.', 403);
      }
    } else if (management) {
      if (!hasPermission(user, 'can_edit') && user.role !== 'supervisor') {
        throw new AuthError('Sem permissão de edição. Solicite liberação ao CEO.', 403);
      }
    }

    if ((command.type === 'approveDayStart' || transferCommands.includes(command.type)) && !isManager(user)) {
      throw new AuthError('Apenas CEO ou Supervisores autorizados podem aprovar início/transferência.', 403);
    }

    const activity = current.workspace.activities.find((a) => a.id === command.id && !a.deleted);
    const ownerId = command.ownerId ?? activity?.ownerId;
    if (!isManager(user) && !management && ownerId) {
      const targetPerson = current.workspace.people.find((p) => p.id === ownerId);
      const userName = user.name.trim().toLowerCase();
      const targetName = targetPerson?.name.trim().toLowerCase() ?? '';
      const matchesPerson =
        !!targetPerson &&
        (targetPerson.authUserId === user.id ||
          targetName === userName ||
          userName.startsWith(targetName + ' '));
      if (!matchesPerson) {
        throw new AuthError('Você só pode registrar jornada e concluir atividades atribuídas a você.', 403);
      }
    }
    const starting = command.type === 'startActivity' || (command.type === 'timer' && !activity?.timer);
    const project = current.workspace.projects.find((p) => p.id === activity?.projectId);
    const noteConfirmation = starting && !!activity && needsNoteAcknowledgement(project, activity.ownerId);
    if (noteConfirmation) {
      if (ownerId !== activity!.ownerId) throw new Error('Esta atividade pertence a outro colaborador.');
      validateNoteConfirmation(project!, command);
    }

    const isCeo = user.role === 'ceo';
    if (
      !isCeo &&
      command.type === 'ready' &&
      activity &&
      (current.workspace.settings.executionResetAt ||
        (dateKey() >= PLAN_START && !isLeader(current.workspace.people.find((p) => p.id === activity.ownerId))))
    ) {
      const blocked = productionStartBlock(current.workspace, activity.id, dateKey(), false);
      if (blocked) throw new Error(blocked);
      if (!activity.timer && !currentExecutionLogs(activity).length) {
        throw new Error('Inicie a atividade antes de concluir.');
      }
    }
    if (!isCeo && command.type === 'ready' && activity) {
      const last = activeDay(current.workspace, activity.ownerId)?.segments.at(-1);
      if (last?.kind === 'break' && !last.endedAt) {
        throw new Error('Confirme que voltou da pausa antes de concluir.');
      }
    }

    transitionGuard(current.workspace, command);
    const attachment = await completionAttachment(current.workspace, command);
    const actorId = user.id;
    const logo = await approvedLogoAttachment(current.workspace, command);
    const at = new Date().toISOString();
    let workspace;

    if (transferCommands.includes(command.type)) {
      workspace = transferCommand(current.workspace, command, by, at);
    } else if (command.type === 'scheduleCorrection') {
      workspace = scheduleCorrection(current.workspace, command, by, at, actorId);
    } else if (command.type === 'approveDayStart') {
      workspace = approveDayStart(current.workspace, command, by, at);
    } else if (command.type === 'confirmDayPlan') {
      workspace = confirmDayPlan(current.workspace, command, by, at);
    } else if (command.type === 'renameProject') {
      workspace = renameProject(current.workspace, command, by, at, actorId);
    } else if (['transitionEnroll', 'transitionReview'].includes(command.type)) {
      workspace = transitionCommand(current.workspace, command, by, at);
    } else if (TRACKING_COMMANDS.includes(command.type) || command.type === 'timer') {
      const a = current.workspace.activities.find((a) => a.id === command.id && !a.deleted);
      if (command.type === 'timer' && !a) throw new Error('Atividade não encontrada.');
      workspace = applyTracking(
        noteConfirmation ? recordNoteAcknowledgement(current.workspace, project!.id, activity!.ownerId, at) : current.workspace,
        command.type === 'timer' ? { ...command, type: a?.timer ? 'pauseActivity' : 'startActivity' } : command,
        actorId,
        at,
        { forceManager: isCeo },
      );
    } else if (command.type === 'removePerson') {
      workspace = removePerson(current.workspace, command, by, actorId, at);
    } else if (command.type === 'gapNote') {
      workspace = annotateGap(current.workspace, command, by, at);
    } else {
      workspace =
        command.type === 'moveCard'
          ? applyMoveCommand(current.workspace, command, actorId)
          : ['deleteCard', 'restoreCard'].includes(command.type)
            ? applyTrashCommand(current.workspace, { ...command, performedBy: by }, actorId)
            : command.type === 'setUrgency'
              ? applyUrgencyCommand(current.workspace, command, actorId)
              : applyCommand(current.workspace, command);
      if (command.type === 'create') {
        const createdProject = workspace.projects.at(-1);
        if (createdProject && !createdProject.driveFolderUrl) {
          const drive = await ensureClientDriveFolder(createdProject.name, createdProject.agency);
          if (drive) {
            createdProject.driveFolderId = drive.folderId;
            createdProject.driveFolderUrl = drive.folderUrl;
          }
        }
      }
    }

    if (!isCeo && management && command.type !== 'applyTransfer') guardOpenSchedules(current.workspace, workspace);
    expireTransfers(workspace, at);
    if (command.type !== 'renameProject' && !TRACKING_COMMANDS.includes(command.type) && command.type !== 'timer') {
      reconcileTracking(workspace, command, at);
    }
    if (management || command.type === 'ready') {
      trackPlanChanges(
        current.workspace,
        workspace,
        at,
        command,
        management ? by : current.workspace.people.find((p) => p.id === ownerId)?.name,
      );
    }
    recordTimeAudit(
      current.workspace,
      workspace,
      command,
      TRACKING_COMMANDS.includes(command.type) || command.type === 'timer' || command.type === 'ready'
        ? current.workspace.people.find((p) => p.id === ownerId)?.name ?? by
        : by,
      at,
    );
    recordCompletionAttachment(workspace, attachment, command);
    recordApprovedLogo(workspace, logo, by, at);
    if (management && command.id) {
      workspace.events.push({
        id: uid(),
        activityId: command.id,
        at,
        text: `Ação de gestão por ${by} (${user.role}): ${command.type}.`,
        actorId,
      });
    }
    if (command.type !== 'renameProject' && workspace.settings.metricsStartAt) {
      for (const a of workspace.activities) a.metricsStartAt = workspace.settings.metricsStartAt;
    }

    if (!(await writeWorkspace(workspace, current.version, current.workspace))) {
      return Response.json(
        { error: 'Outra atualização aconteceu. Tente novamente.', ...toPayload(await read(), user) },
        { status: 409, headers },
      );
    }
    if (['briefing', 'decision', 'moveCard', 'ready', 'projectContract'].includes(command.type)) {
      await notifyJourney();
    }
    return Response.json(
      {
        ...toPayload({ workspace, version: current.version + 1 }, user),
        ...(command.type === 'moveCard' ? { openedActivityId: workspace.movements?.at(-1)?.targetId } : {}),
      },
      { headers },
    );
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : 'Não foi possível salvar.',
        ...(error instanceof ApprovedLogoRequiredError
          ? { code: 'approved_logo_required' }
          : error instanceof AttachmentRequiredError
            ? { code: 'attachment_required', activityId: error.activityId }
            : error instanceof NoteAcknowledgementRequired
              ? { code: 'notes_acknowledgement_required' }
              : {}),
      },
      { status: error instanceof AuthError ? error.status : 400, headers },
    );
  }
}
