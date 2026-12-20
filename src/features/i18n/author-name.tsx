import { T } from "./language";

type Author = { name: string | null; isDeleted?: boolean };

export function AuthorName({ author }: { author: Author | null }) {
  return (
    <bdi>
      {author?.isDeleted ? (
        <T en="Deleted User" ar="مستخدم محذوف" />
      ) : (
        author?.name ?? <T en="Unknown" ar="مستخدم غير معروف" />
      )}
    </bdi>
  );
}
