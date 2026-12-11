import TermsGate from '@/components/TermsGate';

export default function Layout({ children }) {
  return <>{children}<TermsGate /></>;
}
