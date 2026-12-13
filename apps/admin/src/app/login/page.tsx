import { LoginForm } from './LoginForm';

export const metadata = { title: 'Sign in · Digital Ekub admin' };

export default function LoginPage() {
  return (
    <div className="login">
      <LoginForm />
    </div>
  );
}
