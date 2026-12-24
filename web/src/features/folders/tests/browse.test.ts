import { expect, it } from "vitest";
import { matching, nameOf, parentOf, readQuery, tidy } from "../browse";

it.each([
  ["C:\\Users\\Lenovo\\", "C:/Users/Lenovo"],
  ["C:", "C:/"],
  ["/", "/"],
  ["/home/dev/", "/home/dev"],
])("tidies %s", (path, expected) => expect(tidy(path)).toBe(expected));

it.each([
  ["C:/Users", "C:/"],
  ["C:/", undefined],
  ["/home", "/"],
  ["/", undefined],
  ["//server/share/work", "//server/share"],
  ["//server/share", undefined],
])("goes up from %s", (path, expected) =>
  expect(parentOf(path)).toBe(expected),
);

it("names a folder, and a root whole", () => {
  expect(nameOf("C:/Users/Lenovo")).toBe("Lenovo");
  expect(nameOf("D:\\")).toBe("D:/");
});

it.each([
  ["", "C:/work", ""],
  ["app", "C:/work", "app"],
  ["app/", "C:/work/app", ""],
  ["app\\sr", "C:/work/app", "sr"],
  ["..", "C:/", ""],
  ["../otro", "C:/", "otro"],
  ["../../..", "C:/", ".."],
  ["D:", "D:/", ""],
  ["d:\\fotos\\20", "d:/fotos", "20"],
  ["~", "C:/Users/Lenovo", ""],
  ["~/Desk", "C:/Users/Lenovo", "Desk"],
  ["//server/share/a/b", "//server/share/a", "b"],
  ["/etc/ss", "/etc", "ss"],
])("reads %j from C:/work", (text, dir, filter) => {
  expect(readQuery(text, "C:\\work", "C:\\Users\\Lenovo")).toEqual({
    dir,
    filter,
  });
});

it("puts names that start with the text first", () => {
  expect(matching(["my-app", "wrapped", "App", "apps", "docs"], "app")).toEqual(
    ["App", "apps", "my-app", "wrapped"],
  );
});
