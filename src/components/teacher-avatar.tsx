import { Avatar } from "./ui";
import { teacherPhotoUrl } from "@/lib/teacher";

/** Foto pengajar atau inisial bila belum ada foto. */
export function TeacherAvatar({ name, path, size = 56, className }: { name: string; path?: string | null; size?: number; className?: string }) {
  return <Avatar name={name} src={teacherPhotoUrl(path)} size={size} className={className} />;
}
