import AdminLoginForm from "@/components/auth/AdminLoginForm";
import OwnerFrame from "./OwnerFrame";
import OwnerFields from "./OwnerFields";

export default function OwnerLogin({ initialResult }: { initialResult?: string }) {
  return (
    <OwnerFrame title="Connexion">
      <AdminLoginForm kind="owner" initialResult={initialResult}>
        <OwnerFields />
      </AdminLoginForm>
      <a className="rv-local-entry" href="/admin/offline.html">Installer sur mon téléphone</a>
    </OwnerFrame>
  );
}
