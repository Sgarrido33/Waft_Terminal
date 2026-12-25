export const THEME_EDIT_EVENT = "waft://theme-edit";
export type ThemeEditRequest =
  | { action: "create" }
  | { action: "edit"; id: string };
