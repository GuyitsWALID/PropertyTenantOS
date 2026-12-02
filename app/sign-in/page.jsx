import { redirect } from 'next/navigation';
import { getAppSession, managedAuth } from '../../lib/app-auth.js';
import SignInForm from './sign-in-form.jsx';

export default async function SignInPage() {
  if (await getAppSession()) redirect('/');
  return <SignInForm managedAuth={managedAuth} />;
}
