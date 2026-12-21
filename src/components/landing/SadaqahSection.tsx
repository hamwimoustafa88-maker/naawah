import Link from "next/link"
import { Reveal } from "@/components/landing/Reveal"
import { ScrollWords } from "@/components/landing/SectionMotion"
import { GitHubIcon } from "@/components/landing/BrandIcons"
import { GITHUB_URL } from "@/lib/seo/site"

// الصدقة الجارية والمصدر المفتوح قسم واحد بطلب صريح لتخفيف نصوص الصفحة: كانا قسمين
// يكرّران «صدقة جارية» ويشرحان الكود بفقرة طويلة. الشرح الكامل في صفحة /open-source.
// المعرّف open-source لأن رابط «مفتوح المصدر» في الترويسة يشير إليه.
export function SadaqahSection() {
  return (
    <section id="open-source" className="w-full scroll-mt-20 bg-(--home-surface) py-16">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-6 text-center">
        <Reveal>
          <span className="inline-block rounded-full bg-(--home-accent)/10 px-4 py-1.5 text-sm font-bold text-(--home-accent)">
            صدقة جارية
          </span>
        </Reveal>
        <h2 className="sr-only">مجاني ومفتوح المصدر، صدقة جارية</h2>
        <ScrollWords
          text="مجاني بالكامل، صدقة جارية عن أرواح المسلمين"
          className="text-xl leading-relaxed sm:text-2xl"
          fontFamily="var(--font-amiri)"
        />
        <Reveal className="flex flex-col items-center gap-5">
          <p className="max-w-xl text-sm leading-relaxed text-(--home-muted)">
            «إذا ماتَ ابنُ آدمَ انقطعَ عملُه إلا من ثلاثٍ: صدقةٍ جاريةٍ، أو علمٍ يُنتفَعُ به، أو ولدٍ صالحٍ يدعو له»
            <br />
            <span>رواه مسلم</span>
          </p>
          <p className="text-sm text-(--home-muted)">الكود منشور علناً على GitHub برخصة GPL-3.0.</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-(--home-border) px-5 py-2.5 text-sm font-bold text-(--home-fg) transition-colors hover:bg-(--home-bg)"
            >
              <GitHubIcon className="h-4 w-4" />
              الكود على GitHub
            </a>
            <Link
              href="/open-source"
              className="inline-flex min-h-11 items-center rounded-xl bg-(--home-accent) px-5 py-2.5 text-sm font-bold text-white transition-transform hover:scale-[1.02]"
            >
              تفاصيل أكثر
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
