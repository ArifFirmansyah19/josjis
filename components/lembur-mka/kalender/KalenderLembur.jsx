"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  MONTHS,
  NATIONAL_HOLIDAYS_2026,
  WEEKDAYS_SHORT,
} from "../utils/lemburConstants";
import { dateKey } from "../utils/lemburHelpers";

const jam = (v) => String(v || "").slice(0, 5);

function CalendarDay({ date, selected, today, holiday, records = [], onClick }) {
  if (!date) return <div className="min-h-16 border-b border-r border-zinc-100 bg-zinc-50/60 sm:min-h-24" aria-hidden="true" />;
  const key = dateKey(date);
  const libur = Boolean(holiday) || date.getDay() === 0;
  const sabtu = date.getDay() === 6;
  const lembur = records.length > 0;
  const pertama = records[0];

  const latar = lembur
    ? "bg-emerald-50/70 hover:bg-emerald-50"
    : libur
      ? "bg-red-50/50 hover:bg-red-50"
      : sabtu
        ? "bg-amber-50/50 hover:bg-amber-50"
        : "bg-white hover:bg-zinc-50";
  const warnaAngka = today
    ? "bg-[#174C40] text-white"
    : libur
      ? "text-red-600"
      : sabtu
        ? "text-amber-700"
        : "text-zinc-800";

  return (
    <button
      type="button"
      onClick={() => onClick(key)}
      title={holiday || (lembur ? "Lihat lembur" : "Ajukan lembur")}
      aria-label={`${date.getDate()} ${MONTHS[date.getMonth()]}${holiday ? `, ${holiday}` : ""}${lembur ? `, ${records.length} lembur` : ""}`}
      aria-pressed={selected}
      className={[
        "relative flex min-h-16 min-w-0 flex-col items-start justify-start gap-0.5 border-b border-r border-zinc-100 p-1.5 text-left transition sm:min-h-24 sm:p-2",
        latar,
        selected ? "z-10 outline outline-2 -outline-offset-2 outline-[#174C40]" : "",
      ].join(" ")}
    >
      <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${warnaAngka}`}>
        {date.getDate()}
      </span>
      {holiday ? (
        <span className="line-clamp-2 text-[9px] font-medium leading-tight text-red-600 sm:text-[10px]">{holiday}</span>
      ) : null}
      {lembur ? (
        <>
          {/* HP: titik saja; layar lebar: jam lembur */}
          <span className="absolute right-1.5 top-2 h-2 w-2 rounded-full bg-emerald-600 sm:hidden" />
          <span className="hidden w-full truncate rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white sm:block">
            {jam(pertama?.jam_mulai)}–{jam(pertama?.jam_selesai)}
          </span>
          {records.length > 1 ? (
            <span className="hidden text-[10px] font-semibold text-emerald-800 sm:block">+{records.length - 1} lagi</span>
          ) : null}
        </>
      ) : null}
    </button>
  );
}

export default function KalenderLembur({
  calendarMonth,
  calendarYear,
  goToday,
  goPreviousMonth,
  goNextMonth,
  calendarCells,
  selectedDate,
  today,
  getRecordsForDate,
  handleCalendarClick,
}) {
  const tombol =
    "inline-flex h-11 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50";
  return (
    <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-5">
        <h2 className="text-base font-bold text-zinc-900">
          {MONTHS[calendarMonth]} {calendarYear}
        </h2>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={goPreviousMonth} className={`${tombol} w-11`} aria-label="Bulan sebelumnya">
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={goToday} className={`${tombol} px-3 text-sm font-semibold`}>
            Hari ini
          </button>
          <button type="button" onClick={goNextMonth} className={`${tombol} w-11`} aria-label="Bulan berikutnya">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-zinc-200 bg-zinc-50">
        {WEEKDAYS_SHORT.map((day, index) => (
          <div
            key={day}
            className={`py-2 text-center text-xs font-semibold ${index === 0 ? "text-red-600" : index === 6 ? "text-amber-700" : "text-zinc-500"}`}
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 [&>*:nth-child(7n)]:border-r-0">
        {calendarCells.map((date, index) => {
          if (!date) return <CalendarDay key={`empty-${index}`} date={null} />;
          const key = dateKey(date);
          return (
            <CalendarDay
              key={key}
              date={date}
              selected={selectedDate === key}
              today={today === key}
              holiday={NATIONAL_HOLIDAYS_2026[key]}
              records={getRecordsForDate(key)}
              onClick={handleCalendarClick}
            />
          );
        })}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-zinc-200 px-4 py-2.5 text-xs text-zinc-500 sm:px-5">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Ada lembur
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#174C40] ring-2 ring-[#174C40]/20" /> Hari ini
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-red-100 ring-1 ring-red-200" /> Minggu / tanggal merah
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-100 ring-1 ring-amber-200" /> Sabtu
        </span>
      </div>
    </section>
  );
}
