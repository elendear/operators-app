import { createContext, useContext } from "react";
import dayjs from "dayjs";
import { shiftEpoch } from "./data";

// Display the historical shift of the sample documents. Persisted times,
// queue deadlines and elapsed durations always use the real browser clock.
const shiftStart = dayjs(shiftEpoch);
export const ShiftStart = createContext(0);

export function useShiftTime() {
  const startedAt = useContext(ShiftStart);
  return (value: string | number, seconds = false) => {
    // Fixture comments are already in shift time. Browser events are ISO UTC.
    const time =
      typeof value === "string" && !value.endsWith("Z")
        ? dayjs(value)
        : shiftStart.add(dayjs(value).valueOf() - startedAt, "millisecond");
    return time.format(seconds ? "DD.MM.YYYY HH:mm:ss" : "DD.MM.YYYY HH:mm");
  };
}
