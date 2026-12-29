import { redirect } from 'next/navigation';
import { getAppSession, managedAuth } from '../lib/app-auth.js';
import { loadOrganization, loadPortfolio } from '../lib/portfolio-db.mjs';
import { localDate } from '../portfolio.mjs';
import { OrganizationForm } from './sign-in/sign-in-form.jsx';
import Workspace from './workspace.jsx';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const session = await getAppSession();
  if (!session) redirect('/sign-in');
  const organizationName = await loadOrganization(session.user.id);
  if (!organizationName) return <OrganizationForm managedAuth={managedAuth} />;
  const state = await loadPortfolio(session.user.id);
  return (
    <Workspace
      key={session.user.id}
      initialState={state}
      today={localDate()}
      userName={session.user.name ?? ''}
      organizationName={organizationName}
      managedAuth={managedAuth}
    />
  );
}
