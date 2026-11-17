import { cx } from "./ui";
import { initialOf, teacherPhotoUrl } from "@/lib/teacher";

/** Foto pengajar atau inisial bila belum ada foto. */
export function TeacherAvatar({ name, path, size = 56, className }: { name: string; path?: string | null; size?: number; className?: string }) {
  const url = teacherPhotoUrl(path);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={`Foto ${name}`} width={size} height={size} className={cx("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className={cx("grid shrink-0 place-items-center rounded-full bg-brand-soft font-display font-bold text-brand", className)}
          style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>{initialOf(name)}</span>
  );
}
