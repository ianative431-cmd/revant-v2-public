import AccessKeyField from "@/components/auth/AccessKeyField";

export default function OwnerFields({ setup = false }: { setup?: boolean }) {
  return (
    <>
      {(
        [
          ["lastName", "Nom", "family-name"],
          ["firstName", "Prénom", "given-name"],
          ["accessKey", "Clé", "current-password"],
        ] as const
      ).map(([name, label, complete]) => setup && name === "accessKey" ? (
        <AccessKeyField key={name} mode="owner-setup" />
      ) : (
        <label key={name} className="block text-sm">
          {label}
          <input
            className="mt-2 block min-h-12 w-full rounded-xl border px-4 py-3 text-base"
            required
            name={name}
            type={name === "accessKey" ? "password" : "text"}
            autoComplete={complete}
            minLength={name === "accessKey" ? 24 : 2}
            maxLength={name === "accessKey" ? 128 : 60}
            spellCheck={false}
          />
        </label>
      ))}
    </>
  );
}
