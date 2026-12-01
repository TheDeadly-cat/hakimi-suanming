import type { MainRouteReadingScope } from "../lib/main-route-reading-report";
import { ReadingSelectionSave, type SelectionSaveProps } from "./reading-selection-save";

export function ReadingMainRouteSave({ scope, ...props }: SelectionSaveProps & { scope: MainRouteReadingScope | null }) {
  const period = scope && (scope.startYear === scope.endYear ? `${scope.startYear}年` : `${scope.startYear}—${scope.endYear}年`);
  return <ReadingSelectionSave {...props} className="reading-main-route-save" label={period ? `保存 ${period}的解读` : "保存所选年份的解读"} available={!!scope}
    assumption={scope && scope.branchId !== "locked" ? `保存当前所选的${scope.branchId === "forward" ? "顺行" : "逆行"}假设。` : undefined} />;
}
