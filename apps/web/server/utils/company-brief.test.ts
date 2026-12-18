import { expect, it } from "vitest";
import { factualCompanyBrief } from "./company-brief";

it("builds a factual company brief and leaves out empty fields", () => {
  expect(
    factualCompanyBrief({
      businessName: " Мастерская ",
      niche: "Мебель",
      offer: "Столы на заказ",
      tone: "",
      language: "ru",
    }),
  ).toBe(
    "Компания: Мастерская\nНиша: Мебель\nПредложение: Столы на заказ\nЯзык: ru",
  );
});
