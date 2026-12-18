import { AuthFlow } from '@/components/AuthFlow';

export default function Page() {
  return (
    <div className="login">
      <AuthFlow mode="register" />
    </div>
  );
}
