import { AdminBoard } from '@/components/AdminBoard';

export const metadata = { title: '관리자 · ipoipoipo', robots: { index: false, follow: false } };

/** 시바를 누르면 오는 숨은 관리자 페이지. 데이터는 빌드 때 ADMIN_PASSWORD로 잠근 admin.enc.json */
export default function AdminPage() {
  return <AdminBoard />;
}
