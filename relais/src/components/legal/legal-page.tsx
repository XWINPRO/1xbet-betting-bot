import Link from "next/link";
import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { getLegalDocument } from "@/lib/legal";
import { getI18n, getLocale } from "@/i18n/server";

/** Page légale publique (conditions d'utilisation ou confidentialité), en français ou en anglais. */
export async function LegalPage({ kind }: { kind: "terms" | "privacy" }) {
  const [locale, { t }] = await Promise.all([getLocale(), getI18n()]);
  const doc = await getLegalDocument(kind, locale);
  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Brand />
          <LanguageSwitcher compact />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-[-0.015em] text-ink">{doc.title}</h1>
        <p className="mt-1 text-xs text-ink-4">{doc.updated}</p>
        <p className="mt-6 text-[14.5px] leading-relaxed text-ink-2">{doc.intro}</p>
        {doc.sections.map((s) => (
          <section key={s.heading} className="mt-8">
            <h2 className="text-[16px] font-semibold text-ink">{s.heading}</h2>
            {s.bullets?.length ? (
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-ink-2">
                {s.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            ) : null}
            {s.paragraphs?.map((p) => (
              <p key={p} className="mt-3 text-[14px] leading-relaxed text-ink-2">
                {p}
              </p>
            ))}
          </section>
        ))}
        <nav className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-6 text-[13px] text-ink-3">
          <Link href="/conditions" className="hover:text-ink">
            {t("Conditions d'utilisation")}
          </Link>
          <Link href="/confidentialite" className="hover:text-ink">
            {t("Politique de confidentialité")}
          </Link>
          <Link href="/" className="hover:text-ink">
            {t("Accueil")}
          </Link>
        </nav>
      </main>
    </div>
  );
}
