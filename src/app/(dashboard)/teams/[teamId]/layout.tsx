import { getUnreadNotificationCount } from "@/features/notifications/server";
import { requireTeamMember, getUserTeams } from "@/features/teams/server";
import { WorkspaceAssistant } from "@/features/assistant/workspace-assistant";
import { publicText } from "@/features/assistant/prompts";
import { getTaskFormOptions } from "@/features/tasks/server";
import { WorkspaceSidebar } from "@/features/teams/components/sidebar";

export const instant = false;

interface TeamWorkspaceLayoutProps {
  children: React.ReactNode;
  params: Promise<{ teamId: string }>;
}

export default async function TeamWorkspaceLayout(props: TeamWorkspaceLayoutProps) {
  const { teamId } = await props.params;

  // Authoritative server-side tenant boundary check: triggers notFound() if unauthorized
  const { user, team, role } = await requireTeamMember(teamId);
  const [userTeams, initialUnreadNotificationsCount, formOptions] = await Promise.all([
    getUserTeams(user.id),
    getUnreadNotificationCount(user.id),
    role === "MEMBER" ? null : getTaskFormOptions(teamId, { includeProjects: true }),
  ]);

  return (
    <div className="flex min-h-screen w-full flex-col md:h-screen md:flex-row md:overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <WorkspaceAssistant key={`${teamId}:${user.id}:${role}`} teamId={teamId} name={user.name && publicText(user.name)} role={role}
        options={formOptions && {
          projects: formOptions.projects.map(p => ({ ...p, name: publicText(p.name) })),
          members: formOptions.members.map(({ id, name, role }) => ({ id, name: name && publicText(name), role })),
        }} />
      <WorkspaceSidebar
        currentTeam={{ id: team.id, name: team.name }}
        currentRole={role}
        userTeams={userTeams}
        initialUnreadNotificationsCount={initialUnreadNotificationsCount}
        currentUser={{
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        }}
      />
      <div className="flex flex-1 flex-col min-w-0 min-h-0 w-full overflow-y-auto">
        {props.children}
      </div>
    </div>
  );
}
