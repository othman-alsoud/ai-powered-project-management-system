import { expect, it } from "vitest";
import { translateMessage } from "../messages";

it.each([
  ["In Progress", "قيد التنفيذ"],
  ["HIGH", "عالية"],
  ["OWNER", "مالك"],
  ["MEMBER", "عضو"],
  ["Comment posted.", "تم نشر التعليق."],
  ["Current password is required.", "كلمة المرور الحالية مطلوبة."],
  ["Task title is required", "عنوان المهمة مطلوب"],
  ["Invalid email or password.", "البريد الإلكتروني أو كلمة المرور غير صحيحة."],
  ["Task created successfully.", "تم إنشاء المهمة بنجاح."],
  ["You can only edit your own comments.", "يمكنك تعديل تعليقاتك فقط."],
  ["New error", "New error"],
  ["constructor", "constructor"],
])("localizes known application messages and preserves English for %s", (key, arabic) => {
  expect(translateMessage(key, "ar")).toBe(arabic);
  expect(translateMessage(key, "en")).toBe(key);
});
