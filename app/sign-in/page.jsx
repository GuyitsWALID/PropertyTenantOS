import { redirect } from 'next/navigation';
import { getAppSession, managedAuth } from '../../lib/app-auth.js';
import SignInForm from './sign-in-form.jsx';

export const dynamic = 'force-dynamic';

export default async function SignInPage() {
  if (await getAppSession()) redirect('/');
  return <SignInForm managedAuth={managedAuth} />;
}
