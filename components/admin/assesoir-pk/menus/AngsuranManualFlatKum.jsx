"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  Database,
  FileDown,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Search,
  X,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { LapisKembali } from "@/lib/kembali";

// @@LOGIKA-MULAI
// Logo Bank Mandiri dari template JADWAL_ANGS_flat.xls (141 x 48 px).
const LOGO_MANDIRI =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAgEAYABgAAD/4Qo/RXhpZgAATU0AKgAAAAgABwESAAMAAAABAAEAAAEaAAUAAAABAAAAYgEbAAUAAAABAAAAagEoAAMAAAABAAIAAAExAAIAAAAUAAAAcgEyAAIAAAAUAAAAhodpAAQAAAABAAAAnAAAAMgAAABgAAAAAQAAAGAAAAABQWRvYmUgUGhvdG9zaG9wIDcuMAAyMDA4OjAxOjI4IDE2OjAwOjM0AAAAAAOgAQADAAAAAf//AACgAgAEAAAAAQAAAI2gAwAEAAAAAQAAADAAAAAAAAAABgEDAAMAAAABAAYAAAEaAAUAAAABAAABFgEbAAUAAAABAAABHgEoAAMAAAABAAIAAAIBAAQAAAABAAABJgICAAQAAAABAAAJEQAAAAAAAABIAAAAAQAAAEgAAAAB/9j/4AAQSkZJRgABAgEASABIAAD/7QAMQWRvYmVfQ00AAv/uAA5BZG9iZQBkgAAAAAH/2wCEAAwICAgJCAwJCQwRCwoLERUPDAwPFRgTExUTExgRDAwMDAwMEQwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwBDQsLDQ4NEA4OEBQODg4UFA4ODg4UEQwMDAwMEREMDAwMDAwRDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDP/AABEIACwAgAMBIgACEQEDEQH/3QAEAAj/xAE/AAABBQEBAQEBAQAAAAAAAAADAAECBAUGBwgJCgsBAAEFAQEBAQEBAAAAAAAAAAEAAgMEBQYHCAkKCxAAAQQBAwIEAgUHBggFAwwzAQACEQMEIRIxBUFRYRMicYEyBhSRobFCIyQVUsFiMzRygtFDByWSU/Dh8WNzNRaisoMmRJNUZEXCo3Q2F9JV4mXys4TD03Xj80YnlKSFtJXE1OT0pbXF1eX1VmZ2hpamtsbW5vY3R1dnd4eXp7fH1+f3EQACAgECBAQDBAUGBwcGBTUBAAIRAyExEgRBUWFxIhMFMoGRFKGxQiPBUtHwMyRi4XKCkkNTFWNzNPElBhaisoMHJjXC0kSTVKMXZEVVNnRl4vKzhMPTdePzRpSkhbSVxNTk9KW1xdXl9VZmdoaWprbG1ub2JzdHV2d3h5ent8f/2gAMAwEAAhEDEQA/APVUkkklKSSSSUpJJJJSlVyuo4uLpY6bO1bdXf8AmKzep9Vym2vxa2mjby8/ScDw5n7jHfvKhjY92Q8soaXmfc7sP6z1k838UMZnDy8DPLfDZB+b+rD9JuYuUuPuZJcMd9D08ZOuzr1G8NtrdW0/nyCB/WWmDOoWVV0Okti+0ueeQyGj8ZcqvUT1Lp1baq8hxxne1j4G5v8Awbnx/mJ+LmOcwYjPnIcUd7x8HHD+/FacWHJMRwy4T/W4uGX911c3qeJh+2x2608VN1d/5iqLfrAZl1Hs8nSf+pWHiY2TlXFtDDY4mXvJ0E/6S0roMXoVLGfrDzY88hvtaPu9ygHM/EOZnxcuBjxj94DgP96cvm/wGbJg5bAKyEzme3zf4sf+7dKq2u6tttZ3MeJaR4IWRnYuNpbYA79wau/zQsvqOHldPodbg3WNo/wtcyWz/hGH6X9ZZWBVflPLaWmx0+98yB/XsKm5n4hnx1ijgPvkf34S/wBnw+qbHi5THOJyHIPbH+DL/C4nrqra7qxZW4OY7UEKap9PwXYjHB1hc55ktH0Qf5KuLQwSySxxlljwZCPVG7otWYiJERPFHoX/0PSurdUxOkdPu6jmlzcbHANha0uIBc2v6Df5T1z2X/jO+qmLZRW66y117GWn0qy702vAe0X/ALtm13vqZ6ljFZ/xh/8AiM6p/wAW3/z5WuewemdPP+Ka2w0ML7MW7Je+BuNzXWOrv3/S9Svb7FLCMeHilfzcOi2RN0O1u71P/GP9VenWVVHIdlWXMbYG4zDZtY8b63WH2t97f8F/Pf8ABrTyfrN0PG6MzrluU39m2BprvaHO3bjtY1tbGmzfu9uzZ7P8IuS+qXS+n3f4s8l1mPW5+VVl2XuLRLnsdcyl8/mupbWz0v8ARrH+r31rb0H6g45djtzcvIzbWYlFn0A5uy42u0P81a9u3Z7/AFbETiibEbJEuH+8jiO5rZ7Lpn+Mb6r9Sza8Gu6yjIuIbS2+t1Yc530GNfqzdZ/g9/01cz/rl9X+m9Qv6fnZBx7san17S9rgzYYLQx8fpLXbvZVX+kevOv8AGDV9ahidPzPrA/DFrrHCivEaRZWYbYWvufu37Nv5n+EWr1LFxsz/ABv49GVW26n0mWGt4lpdXTc+sub+dsf70fbhoda4ZE0eL5EcZ28R+L0PSfrl9VPrNmDCq3fadTSzIZsLw3V/oPl30W+/0t3qfyEfrX11+rX1cubg5Lz64ALsfHZvLA7VnqxtZW5/0tm71fz1zf1zxqcb/GD9W8ihgqsyLaxc5gA3bbWsDnx+d6dz6/6ih/i6poyvrb1/Lz2tf1Kq1xqD4Lm7rbmZLmNP0Nvp49X8hn6NNGDECcojvHX98/o/Ou450IE9f8H7ENfVen9Y/wAaPSuo9Pt9bGtogOEghzacrdXYw/QsZ+6uvq+uP1dzcbqVm97qek6ZwfU6ANz6/a2D6nvpf9Fctk4+Jj/44MNuK1jPUYbL2sAA9V1GRuc5o/wljPTscsnov/Jf18+B/wDPmanzhGQF3XDHf+tLhWiRBPmX0DC+uP1YsycHp2HfN/UGb8ellbhDSHuDrfaG07vSd7LP0itdA+s3SfrDXdb0x77GY7gywvY5mrhuEbwFz/8Aiv6R01v1cx+pfZ2Ozb7LXvvc0OeC176GNrsd7q2trb+YqH+Jr/k7qX/Hs/6hMOOERMR/ydBcJEkX+lq+ieSZjGMG1jQ0eAED8E5TqJcsnSSSU//R9E+sHSG9b6Pk9LfaaG5LQ02tAcRDm2fRd/UVTH+rFdP1UP1a+0OdWaH4/wBp2gOiwuO/052+3etxJOHFwituL/noNX9PwcTo/wBWmdL+rR6A3Idawsur+0FoDv05sdu2SW+z1VjD/Fj0531dr6Jbl2OfRe/Ioyw1oc0vAY+s1y5r6nNb+8u0STh7lmru/wDnIPDXg8Lnf4sHdRx2jqPW8vLy6yG1X2gOayqIdUyhz/p2O2vsu9T8xbD/AKoVv+t9f1oOU71K6/T+zbBtP6N9G71J3f4TeuiSTj7vXsf3fl/SQOD8v7Hn+ufVKvrHWumdWdlOpd0twe2prQQ+Htthzyfb9BZ3W/8AF3TndXPWOl9Qu6Pm2EuufQJDnEbX2M2vpfU+1v8APe/07f8ARrsUkI+5pXY124Unh6vIdN/xd4nTutYXWKs262/FD3ZBu97si2wWMsyLbXO3M9t23Z/wafD/AMX9OLjdcxxnPeOugh7ixo9L3XWez3fpP6QuuTJH3et9Ps/RQODo5n1b6G3oHR6elsudkNoLyLXANJ3vdb9Fs/vqn9UPqjV9V8fIorynZQyXtsLntDI2jZHtLl0CSaeP1X39fmu00/BZOkkmJUkkkkp//9n/7Q76UGhvdG9zaG9wIDMuMAA4QklNBCUAAAAAABAAAAAAAAAAAAAAAAAAAAAAOEJJTQPtAAAAAAAQAGADEgABAAEAYAMSAAEAAThCSU0EJgAAAAAADgAAAAAAAAAAAAA/gAAAOEJJTQQNAAAAAAAEAAAAeDhCSU0EGQAAAAAABAAAAB44QklNA/MAAAAAAAkAAAAAAAAAAAEAOEJJTQQKAAAAAAABAAA4QklNJxAAAAAAAAoAAQAAAAAAAAABOEJJTQP1AAAAAABIAC9mZgABAGxmZgAGAAAAAAABAC9mZgABAKGZmgAGAAAAAAABADIAAAABAFoAAAAGAAAAAAABADUAAAABAC0AAAAGAAAAAAABOEJJTQP4AAAAAABwAAD/////////////////////////////A+gAAAAA/////////////////////////////wPoAAAAAP////////////////////////////8D6AAAAAD/////////////////////////////A+gAADhCSU0EAAAAAAAAAgABOEJJTQQCAAAAAAAEAAAAADhCSU0ECAAAAAAAEAAAAAEAAAJAAAACQAAAAAA4QklNBB4AAAAAAAQAAAAAOEJJTQQaAAAAAANJAAAABgAAAAAAAAAAAAAAMAAAAI0AAAAKAFUAbgB0AGkAdABsAGUAZAAtADEAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAI0AAAAwAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAEAAAAAAABudWxsAAAAAgAAAAZib3VuZHNPYmpjAAAAAQAAAAAAAFJjdDEAAAAEAAAAAFRvcCBsb25nAAAAAAAAAABMZWZ0bG9uZwAAAAAAAAAAQnRvbWxvbmcAAAAwAAAAAFJnaHRsb25nAAAAjQAAAAZzbGljZXNWbExzAAAAAU9iamMAAAABAAAAAAAFc2xpY2UAAAASAAAAB3NsaWNlSURsb25nAAAAAAAAAAdncm91cElEbG9uZwAAAAAAAAAGb3JpZ2luZW51bQAAAAxFU2xpY2VPcmlnaW4AAAANYXV0b0dlbmVyYXRlZAAAAABUeXBlZW51bQAAAApFU2xpY2VUeXBlAAAAAEltZyAAAAAGYm91bmRzT2JqYwAAAAEAAAAAAABSY3QxAAAABAAAAABUb3AgbG9uZwAAAAAAAAAATGVmdGxvbmcAAAAAAAAAAEJ0b21sb25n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ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIAo8P3hwYWNrZXQgZW5kPSd3Jz8+/+4ADkFkb2JlAGRAAAAAAf/bAIQAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQICAgICAgICAgICAwMDAwMDAwMDAwEBAQEBAQEBAQEBAgIBAgIDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMD/8AAEQgAMACNAwERAAIRAQMRAf/dAAQAEv/EAKMAAAEEAwEBAQAAAAAAAAAAAAAGBwgKAQIJAwQFAQABAwUBAAAAAAAAAAAAAAAABQcIAQIDBAYJEAAABgEDAwMBBgYCAwAAAAABAgMEBQYHABEIIRIJMRMUUUFxkSIVCvBhgTJSFrEXQiQlEQABAgUDAgQDBQgCAwAAAAABAgMAEQQFBiExEkEHUWEiE3EUCIGRoTIjscFCUmIVFgnRcjNTc//aAAwDAQACEQMRAD8Av8aIINEEGiCDRBBogg0QQaIINBMtTtBDCZG5JYuxu4NGPpgZ2fIPapA1wUJB41N1DaRcCukwjR3D+1ZUqnp+XqGou95/rA7Kdkfdo8hv5rcgSCfk6MJddH/0WVIZa10k44lQ/lhzMR7S5nmCE1dJbzT2qcjUPzQ2PGWhUqQ/lSfjCMovL7GtysTSsPGU5VJGQWI1j15wkeMY6dqm7EmZnzJ64Bm5XPsVMFyplVMcpSGMYwF1wPaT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";
const LOGO_RASIO = 141 / 48;

const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// "75.000.000" -> 75000000, "0,96" -> 0.96
function angka(text) {
  const t = String(text ?? "").trim();
  if (!t) return 0;
  const bersih = t.replace(/[^\d,.-]/g, "");
  const n = Number(bersih.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function ribuan(text) {
  const digits = String(text ?? "").replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("id-ID") : "";
}

function uang(n) {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n || 0);
}

function persen(rate) {
  return `${(rate * 100).toLocaleString("id-ID", { maximumFractionDigits: 4 })}%`;
}

// Tanggal tiap bulan mengikuti tanggal angsuran pertama (dipotong ke akhir bulan bila perlu).
function tambahBulan(iso, jumlah) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + jumlah, 1));
  const akhir = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, akhir));
  return target.toISOString().slice(0, 10);
}

// 2026-09-24 -> 24-Sep-26
function tglPendek(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${String(d).padStart(2, "0")}-${BLN[m - 1]}-${String(y).slice(2)}`;
}

function serialExcel(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000 + 25569;
}

// Penandatangan mengikuti unit aktif.
const PENANDATANGAN = {
  JKK1: { nama: "Simon Rio Bertus Simbolon", jabatan: "MBM" },
  JKK2: { nama: "Novi Hendri", jabatan: "Penyelia Unit" },
};

function kenaliUnit(unit) {
  const teks = [unit?.code, unit?.value, unit?.kode, unit?.name, unit?.nama]
    .filter(Boolean)
    .join(" ")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (/JKK1|KUNING1/.test(teks)) return "JKK1";
  if (/JKK2|KUNING2/.test(teks)) return "JKK2";
  return "";
}

const ADENDUM_BOLEH = ["1", "2", "3", "4", "5"];
const KOLOM_PK =
  "id,nama_debitur,nomor_pk,addendum_ke,rekening_kredit,limit_kredit,bunga_per_tahun,jangka_waktu,tanggal_pk,tanggal_acuan_angsuran,status_pk";

// Data PK -> isian kalkulator
function petaPk(pk) {
  const limit = Number(pk?.limit_kredit);
  const bunga = Number(pk?.bunga_per_tahun);
  return {
    nama: String(pk?.nama_debitur || ""),
    pokok: Number.isFinite(limit) && limit > 0 ? ribuan(String(Math.round(limit))) : "",
    bungaTahun:
      Number.isFinite(bunga) && bunga > 0 ? String(bunga).replace(".", ",") : "",
    tenor: pk?.jangka_waktu ? String(pk.jangka_waktu) : "",
    tgl:
      pk?.tanggal_acuan_angsuran ||
      (pk?.tanggal_pk ? tambahBulan(pk.tanggal_pk, 1) : ""),
  };
}

function namaBerkas(nama) {
  return String(nama || "")
    .replace(/[^A-Za-z0-9 ._-]/g, "")
    .replace(/\s+/g, " ")
    .trim() || "Debitur";
}

// Rumus sama dengan template: angsuran = (1 + bunga × tenor) × pokok ÷ tenor
function hitungJadwal({ pokok, tenor, rate, tglPertama, tabungan }) {
  if (!(pokok > 0) || !(tenor >= 1) || tenor > 360 || !(rate >= 0)) return null;

  const angs = ((1 + rate * tenor) * pokok) / tenor;
  const pokokBln = pokok / tenor;
  const bungaBln = angs - pokokBln;

  let baki = pokok;
  const rows = [];

  for (let i = 1; i <= tenor; i += 1) {
    const awal = baki;
    baki = awal - pokokBln;
    if (Math.abs(baki) < 0.005) baki = 0;

    rows.push({
      ke: i,
      tgl: tglPertama ? tambahBulan(tglPertama, i - 1) : "",
      awal,
      jumlah: angs,
      pokok: pokokBln,
      bunga: bungaBln,
      baki,
    });
  }

  return {
    angs,
    pokokBln,
    bungaBln,
    total: angs + (tabungan || 0),
    hari: tglPertama ? Number(tglPertama.split("-")[2]) : null,
    rows,
  };
}

// Isi sel Excel dengan susunan dan rumus yang sama seperti template.
function bangunSel(d) {
  const cells = [];
  const put = (a, v, o = {}) => cells.push({ a, v, ...o });
  const FMT = "#,##0.00";
  const n = d.tenor;
  const last = 13 + n;

  put("A3", "JADWAL ANGSURAN");
  put("A5", "Nama Debitur");
  put("D5", d.nama);
  put("F5", "Pinjaman Pokok");
  put("G5", d.pokok, { z: FMT });
  put("A6", "Suku Bunga flat");
  put("D6", d.rate, { z: "0.00##%" });
  put("E6", "per bulan flat");
  put("F6", "Angsuran/bulan");
  put("G6", d.angs, { f: "(1+D6*D7)*G5/D7", z: FMT });
  put("A7", "Jangka Waktu");
  put("D7", n);
  put("E7", "bulan");
  put("F7", "Tabungan TRM");
  if (d.tabungan > 0) put("G7", d.tabungan, { z: FMT });
  put("A8", "Tanggal Angsuran");
  if (d.hari) put("D8", d.hari);
  put("F8", "TOTAL /bulan");
  put("G8", d.total, { f: "G7+G6", z: FMT });

  ["Angsuran", "Tanggal", "Pokok", "Jumlah Angsuran", "Angsuran Pokok", "Angsuran Bunga", "Baki Debet"].forEach(
    (t, i) => put(`${"ABCDEFG"[i]}11`, t),
  );
  ["ke", "Angsuran", "Rp", "Rp", "Rp", "Rp", "Rp"].forEach((t, i) =>
    put(`${"ABCDEFG"[i]}12`, t),
  );

  put("A13", 0);
  put("C13", d.pokok, { f: "$G$5", z: FMT });
  put("G13", d.pokok, { f: "SUM(C13-E13)", z: FMT });

  d.rows.forEach((r, i) => {
    const x = 14 + i;
    put(`A${x}`, r.ke, { f: `+A${x - 1}+1` });
    if (r.tgl) put(`B${x}`, serialExcel(r.tgl), { z: "dd-mmm-yy" });
    put(`C${x}`, r.awal, { f: `$G${x - 1}`, z: FMT });
    put(`D${x}`, r.jumlah, { f: "$G$6", z: FMT });
    put(`E${x}`, r.pokok, { f: "$G$5/$D$7", z: FMT });
    put(`F${x}`, r.bunga, { f: `$D${x}-$E${x}`, z: FMT });
    put(`G${x}`, r.baki, { f: `SUM(C${x}-E${x})`, z: FMT });
  });

  put(`A${last + 2}`, "Angsuran sudah ada tiga hari sebelum jatuh tempo");
  put(`A${last + 4}`, "PT. Bank Mandiri (Persero) Tbk");
  put(`A${last + 5}`, d.kcp);
  if (d.tampilDebitur) put(`E${last + 5}`, "Debitur");
  put(`A${last + 9}`, d.penandatangan);
  put(`A${last + 10}`, d.jabatan);
  if (d.tampilDebitur) put(`E${last + 9}`, d.nama);

  return {
    cells,
    ref: `A1:G${last + 10}`,
    merges: [{ s: { r: 2, c: 0 }, e: { r: 2, c: 6 } }],
    cols: [8, 11, 16, 16, 16, 16, 18],
  };
}

// Susun workbook Excel (exceljs): logo, garis tabel, huruf, dan rumus seperti template.
async function bangunWorkbook(ExcelJS, d) {
  const { cells } = bangunSel(d);
  const last = 13 + d.tenor;
  const THIN = { style: "thin" };
  const KOTAK = { top: THIN, left: THIN, bottom: THIN, right: THIN };
  const huruf = (size, bold = false) => ({ name: "Arial", size, bold });

  const wb = new ExcelJS.Workbook();
  wb.creator = "Bank Mandiri";
  // Hitung ulang semua rumus saat file dibuka di Excel
  wb.calcProperties = { fullCalcOnLoad: true };
  const ws = wb.addWorksheet(`${d.tenor} bulan`, {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });
  ws.columns = [8, 12, 17, 17, 17, 17, 20].map((width) => ({ width }));
  ws.pageSetup.printArea = `A1:G${last + 10}`;

  cells.forEach(({ a, v, f, z }) => {
    if (v === undefined || v === null) return;
    const c = ws.getCell(a);
    c.value = f ? { formula: f, result: v } : v;
    if (z) c.numFmt = z;
    c.font = huruf(10);
  });

  ws.getRow(1).height = 18;
  ws.getRow(2).height = 18;
  ws.getRow(3).height = 22;

  const judul = ws.getCell("A3");
  judul.font = huruf(14, true);
  judul.alignment = { horizontal: "center", vertical: "middle" };

  // Blok keterangan (baris 5-8): semua sel berkotak
  for (let row = 5; row <= 8; row += 1) {
    for (let col = 1; col <= 7; col += 1) {
      const c = ws.getCell(row, col);
      c.border = KOTAK;
      if (!c.font || !c.font.name) c.font = huruf(10);
      c.alignment = { vertical: "middle", horizontal: col === 7 ? "right" : "left" };
    }
  }
  ["D5", "D6", "D7", "D8"].forEach((a) => {
    const c = ws.getCell(a);
    c.font = huruf(10, true);
    c.alignment = { horizontal: "right", vertical: "middle" };
  });
  ws.getCell("G6").font = huruf(10, true);
  ws.getCell("F8").font = huruf(10, true);
  ws.getCell("G8").font = huruf(14, true);
  ws.getRow(8).height = 21;
  ["A5:C5", "A6:C6", "A7:C7", "A8:C8"].forEach((rng) => ws.mergeCells(rng));
  ws.getCell("D5").alignment = { horizontal: "right", vertical: "middle", shrinkToFit: true };
  ws.mergeCells("A3:G3");

  // Kepala tabel (baris 11-12) dan isi tabel
  for (let row = 11; row <= last; row += 1) {
    for (let col = 1; col <= 7; col += 1) {
      const c = ws.getCell(row, col);
      c.border = KOTAK;
      c.font = huruf(8);
      c.alignment = {
        vertical: "middle",
        horizontal: row <= 12 || col <= 2 ? "center" : "right",
      };
    }
  }

  // Penutup
  const A = (n) => ws.getCell(`A${last + n}`);
  const E = (n) => ws.getCell(`E${last + n}`);
  [A(9), E(9)].forEach((c) => {
    c.font = huruf(10, true);
  });

  const logo = wb.addImage({ base64: LOGO_MANDIRI, extension: "jpeg" });
  ws.addImage(logo, {
    tl: { col: 5.05, row: 0.1 },
    ext: { width: 108, height: 36.8 },
  });

  return wb;
}

// Gambar jadwal ke dokumen jsPDF (A4 tegak). Bisa lebih dari satu halaman.
function gambarPdf(doc, d) {
  const ML = 15;
  const LEBAR = [12, 22, 30, 30, 28, 28, 30];
  const X = LEBAR.reduce((acc, w, i) => [...acc, acc[i] + w], [ML]);
  const KANAN = X[X.length - 1];
  const BAWAH = 282;
  const RH = 4.2;

  const teks = (t, x, y, o) => doc.text(String(t), x, y, o);
  const muat = (t, lebarMax, ukuran) => {
    doc.setFontSize(ukuran);
    let s = ukuran;
    while (s > 6 && doc.getTextWidth(String(t)) > lebarMax) {
      s -= 0.5;
      doc.setFontSize(s);
    }
  };

  doc.setDrawColor(60);
  doc.setLineWidth(0.15);
  doc.setTextColor(0);

  let y = 15;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  // Logo di kanan atas (paling atas), proporsi asli
  const LG_H = 11;
  doc.addImage(LOGO_MANDIRI, "JPEG", KANAN - LG_H * LOGO_RASIO, 7, LG_H * LOGO_RASIO, LG_H);
  // Judul di bawah logo
  y = 28;
  teks("JADWAL ANGSURAN", (ML + KANAN) / 2, y, { align: "center" });
  y += 7;

  // Blok keterangan
  const H = 5.5;
  doc.rect(ML, y, 90, H * 4);
  doc.rect(ML + 90, y, 90, H * 4);
  for (let i = 1; i < 4; i += 1) {
    doc.line(ML, y + H * i, ML + 180, y + H * i);
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const by = (i) => y + H * i + 3.8;

  teks("Nama Debitur", ML + 2, by(0));
  teks("Suku Bunga flat", ML + 2, by(1));
  teks("Jangka Waktu", ML + 2, by(2));
  teks("Tanggal Angsuran", ML + 2, by(3));

  doc.setFont("helvetica", "bold");
  // Nama rata kanan, sejajar angka Jangka Waktu. Nama panjang diperkecil dulu,
  // kalau masih terlalu lebar dilebarkan sampai tepi kotak.
  muat(d.nama, 36, 9);
  if (doc.getTextWidth(d.nama) > 36) {
    muat(d.nama, 62, 9);
    teks(d.nama, ML + 88, by(0), { align: "right" });
  } else {
    teks(d.nama, ML + 62, by(0), { align: "right" });
  }
  doc.setFontSize(9);
  teks(persen(d.rate), ML + 62, by(1), { align: "right" });
  teks(String(d.tenor), ML + 62, by(2), { align: "right" });
  if (d.hari) teks(String(d.hari), ML + 62, by(3), { align: "right" });

  doc.setFont("helvetica", "normal");
  teks("per bulan flat", ML + 64, by(1));
  teks("bulan", ML + 64, by(2));

  const RX = ML + 92;
  const RV = ML + 178;
  teks("Pinjaman Pokok", RX, by(0));
  teks("Angsuran/bulan", RX, by(1));
  teks("Tabungan TRM", RX, by(2));
  teks("TOTAL /bulan", RX, by(3));

  teks(uang(d.pokok), RV, by(0), { align: "right" });
  doc.setFont("helvetica", "bold");
  teks(uang(d.angs), RV, by(1), { align: "right" });
  if (d.tabungan > 0) {
    doc.setFont("helvetica", "normal");
    teks(uang(d.tabungan), RV, by(2), { align: "right" });
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  teks(uang(d.total), RV, by(3) + 0.3, { align: "right" });

  y += H * 4 + 6;

  const kepala = () => {
    const top = y;
    const judul = [
      ["Angsuran", "ke"],
      ["Tanggal", "Angsuran"],
      ["Pokok", "Rp"],
      ["Jumlah Angsuran", "Rp"],
      ["Angsuran Pokok", "Rp"],
      ["Angsuran Bunga", "Rp"],
      ["Baki Debet", "Rp"],
    ];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    judul.forEach(([a, b], i) => {
      const cx = (X[i] + X[i + 1]) / 2;
      teks(a, cx, y + 3.3, { align: "center" });
      teks(b, cx, y + 6.8, { align: "center" });
    });
    doc.line(ML, y, KANAN, y);
    doc.line(ML, y + 8, KANAN, y + 8);
    y += 8;
    return top;
  };

  const tutupTabel = (top) => {
    X.forEach((x) => doc.line(x, top, x, y));
  };

  const baris = (cols, tebal) => {
    doc.setFont("helvetica", tebal ? "bold" : "normal");
    doc.setFontSize(7.5);
    cols.forEach((t, i) => {
      if (t === "" || t == null) return;
      if (i === 0) teks(t, (X[0] + X[1]) / 2, y + 3, { align: "center" });
      else if (i === 1) teks(t, (X[1] + X[2]) / 2, y + 3, { align: "center" });
      else teks(t, X[i + 1] - 1.5, y + 3, { align: "right" });
    });
    y += RH;
    doc.line(ML, y, KANAN, y);
  };

  let top = kepala();

  baris(["0", "", uang(d.pokok), "", "", "", uang(d.pokok)]);

  d.rows.forEach((r) => {
    if (y + RH > BAWAH) {
      tutupTabel(top);
      doc.addPage();
      y = 15;
      top = kepala();
    }
    baris([
      String(r.ke),
      tglPendek(r.tgl),
      uang(r.awal),
      uang(r.jumlah),
      uang(r.pokok),
      uang(r.bunga),
      uang(r.baki),
    ]);
  });
  tutupTabel(top);

  // Penutup
  const TINGGI_PENUTUP = 52;
  if (y + TINGGI_PENUTUP > BAWAH + 8) {
    doc.addPage();
    y = 15;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  y += 7;
  teks("Angsuran sudah ada tiga hari sebelum jatuh tempo", ML, y);
  y += 8;
  teks("PT. Bank Mandiri (Persero) Tbk", ML, y);
  y += 5;
  teks(d.kcp, ML, y);
  if (d.tampilDebitur) teks("Debitur", ML + 105, y);
  y += 24;
  doc.setFont("helvetica", "bold");
  teks(d.penandatangan, ML, y);
  if (d.tampilDebitur) teks(d.nama, ML + 105, y);
  doc.setFont("helvetica", "normal");
  y += 5;
  teks(d.jabatan, ML, y);
}
// @@LOGIKA-SELESAI

const inputCls =
  "h-12 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-semibold text-zinc-600">
        {label}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-zinc-400">{hint}</span>}
    </label>
  );
}

function hariIniJakarta() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}

// Lebar rancangan dokumen (px) saat pratinjau "Sesuai layar" di HP.
const LEBAR_FIT = 560;

export default function AngsuranManualFlatKum() {
  const { activeUnit } = useUnit();
  const [nama, setNama] = useState("");
  const [pokok, setPokok] = useState("");
  const [bungaTahun, setBungaTahun] = useState("");
  const [tenor, setTenor] = useState("");
  const [tglPertama, setTglPertama] = useState("");
  const [tabungan, setTabungan] = useState("");
  const [kcp, setKcp] = useState("KCP Kuamang Kuning");
  const [penandatangan, setPenandatangan] = useState("");
  const [jabatan, setJabatan] = useState("");
  const [tampilDebitur, setTampilDebitur] = useState(false);
  const [sibuk, setSibuk] = useState("");
  const [info, setInfo] = useState(null);
  const disentuh = useRef(false);
  const unitKey = kenaliUnit(activeUnit);

  const [pkBuka, setPkBuka] = useState(false);
  const [pkDaftar, setPkDaftar] = useState([]);
  const [pkMuat, setPkMuat] = useState(false);
  const [pkError, setPkError] = useState("");
  const [pkCari, setPkCari] = useState("");
  const [sumberPk, setSumberPk] = useState(null);
  const unitIdRef = useRef("");

  // Tanggal angsuran pertama: bulan depan, tanggal sama dengan hari ini.
  useEffect(() => {
    setTglPertama(tambahBulan(hariIniJakarta(), 1));
  }, []);

  // JKK 1: Simon Rio (MBM). JKK 2: Novi Hendri (Penyelia Unit).
  useEffect(() => {
    const p = PENANDATANGAN[unitKey];
    disentuh.current = false;
    setPenandatangan(p ? p.nama : "");
    setJabatan(p ? p.jabatan : "");
  }, [unitKey]);

  const d = useMemo(() => {
    // Bunga per bulan otomatis = bunga per tahun ÷ 12
    const rate = angka(bungaTahun) / 100 / 12;
    const hasil = hitungJadwal({
      pokok: angka(pokok),
      tenor: Math.floor(angka(tenor)),
      rate,
      tglPertama,
      tabungan: angka(tabungan),
    });
    if (!hasil) return null;

    return {
      ...hasil,
      nama: (nama.trim() || "-").toUpperCase(),
      pokok: angka(pokok),
      tenor: Math.floor(angka(tenor)),
      rate,
      tabungan: angka(tabungan),
      kcp: kcp.trim() || "KCP Kuamang Kuning",
      penandatangan: penandatangan.trim() || "-",
      jabatan: jabatan.trim() || "-",
      tampilDebitur,
    };
  }, [nama, pokok, bungaTahun, tenor, tglPertama, tabungan, kcp, penandatangan, jabatan, tampilDebitur]);

  // Pratinjau di HP: "fit" = diperkecil agar muat lebar layar, "asli" = ukuran
  // dokumen sebenarnya (digeser ke samping).
  const [modeLihat, setModeLihat] = useState("fit");
  const [skala, setSkala] = useState(1);
  const kotakLihat = useRef(null);
  const adaJadwal = Boolean(d);

  useEffect(() => {
    const el = kotakLihat.current;
    if (!el) return undefined;

    const hitung = () => {
      const hp = !window.matchMedia("(min-width: 640px)").matches;

      if (!hp || modeLihat !== "fit") {
        setSkala(1);
        return;
      }

      const isi = el.clientWidth - 16; // padding kotak (p-2 kiri + kanan)
      setSkala(Math.max(0.3, Math.min(1, isi / LEBAR_FIT)));
    };

    hitung();
    const ro = new ResizeObserver(hitung);
    ro.observe(el);
    window.addEventListener("resize", hitung);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", hitung);
    };
  }, [modeLihat, adaJadwal]);

  const bukaPk = async () => {
    setPkBuka(true);
    setPkCari("");
    setPkError("");
    setPkMuat(true);

    try {
      let uid = unitIdRef.current;
      const kode = String(activeUnit?.code || "").toUpperCase();

      if (!uid && kode) {
        const { data: units } = await supabase
          .from("unit")
          .select("id,kode_unit,kode_legacy");
        const unit = (units || []).find(
          (u) =>
            String(u.kode_unit || "").toUpperCase() === kode ||
            String(u.kode_legacy || "").toUpperCase() === kode,
        );
        uid = unit?.id || "";
        unitIdRef.current = uid;
      }

      let q = supabase
        .from("pk")
        .select(KOLOM_PK)
        .eq("jenis_pengajuan_kredit", "KUM")
        .in("addendum_ke", ADENDUM_BOLEH)
        .order("updated_at", { ascending: false })
        .limit(500);
      if (uid) q = q.eq("unit_id", uid);

      const { data, error } = await q;
      if (error) throw error;
      setPkDaftar(data || []);
    } catch (err) {
      console.error(err);
      setPkError(err?.message || "Gagal memuat data PK.");
      setPkDaftar([]);
    } finally {
      setPkMuat(false);
    }
  };

  const pilihPk = (pk) => {
    const p = petaPk(pk);
    setNama(p.nama);
    setPokok(p.pokok);
    setBungaTahun(p.bungaTahun);
    setTenor(p.tenor);
    if (p.tgl) setTglPertama(p.tgl);
    setTabungan("");
    setSumberPk({
      nama: p.nama,
      adendum: pk.addendum_ke,
      nomorPk: pk.nomor_pk,
      bungaKosong: !p.bungaTahun,
    });
    setPkBuka(false);
    setInfo(null);
  };

  const pkTampil = useMemo(() => {
    const k = pkCari.trim().toLowerCase();
    if (!k) return pkDaftar;
    return pkDaftar.filter((p) =>
      [p.nama_debitur, p.nomor_pk, p.rekening_kredit].some((v) =>
        String(v || "").toLowerCase().includes(k),
      ),
    );
  }, [pkDaftar, pkCari]);

  const reset = () => {
    setSumberPk(null);
    setNama("");
    setPokok("");
    setBungaTahun("");
    setTenor("");
    setTabungan("");
    setInfo(null);
    setTglPertama(tambahBulan(hariIniJakarta(), 1));
  };

  const unduhPdf = async () => {
    if (!d || sibuk) return;
    setSibuk("pdf");
    setInfo(null);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
      gambarPdf(doc, d);
      doc.save(`Jadwal Angsuran ${namaBerkas(d.nama)}.pdf`);
      setInfo({ ok: true, text: "PDF jadwal angsuran berhasil dibuat." });
    } catch (err) {
      console.error(err);
      setInfo({ ok: false, text: `Gagal membuat PDF: ${err?.message || err}` });
    } finally {
      setSibuk("");
    }
  };

  const unduhExcel = async () => {
    if (!d || sibuk) return;
    setSibuk("xlsx");
    setInfo(null);
    try {
      // Paket siap pakai untuk browser. Impor "exceljs" biasa membuat Turbopack
      // di Windows gagal membuat junction untuk rimraf (os error 1).
      const mod = await import("exceljs/dist/exceljs.min.js");
      const ExcelJS = mod.default || mod;
      const wb = await bangunWorkbook(ExcelJS, d);
      const buf = await wb.xlsx.writeBuffer();

      const blob = new Blob([buf], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Jadwal Angsuran ${namaBerkas(d.nama)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setInfo({ ok: true, text: "Excel jadwal angsuran berhasil dibuat." });
    } catch (err) {
      console.error(err);
      setInfo({ ok: false, text: `Gagal membuat Excel: ${err?.message || err}` });
    } finally {
      setSibuk("");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-blue-50 p-2.5">
          <Calculator className="h-5 w-5 text-blue-700" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-zinc-900">
            Angsuran Manual Flat KUM
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Bunga flat per tahun dibagi 12 menjadi bunga per bulan. Angsuran = (1 +
            bunga per bulan × bulan) × pokok ÷ bulan.
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
        <button
          type="button"
          onClick={bukaPk}
          className="mb-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white transition hover:bg-blue-800"
        >
          <Database className="h-4 w-4" />
          Ambil dari Database PK
        </button>

        {sumberPk && (
          <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 break-words">
                Data dari PK <b>{sumberPk.nama}</b> · Adendum {sumberPk.adendum}
                {sumberPk.nomorPk ? ` · ${sumberPk.nomorPk}` : ""}
              </p>
              <button
                type="button"
                onClick={() => setSumberPk(null)}
                className="shrink-0 font-semibold text-blue-700 underline"
              >
                Tutup
              </button>
            </div>
            {sumberPk.bungaKosong && (
              <p className="mt-1 font-semibold text-amber-700">
                Bunga per tahun belum diisi di PK, isi manual di bawah.
              </p>
            )}
            <p className="mt-1 text-blue-700">
              Semua isian di bawah masih bisa diubah.
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama debitur" className="sm:col-span-2">
            <input
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="SUSI SULASTRI"
              className={`${inputCls} uppercase`}
            />
          </Field>

          <Field label="Pinjaman pokok (Rp)">
            <input
              inputMode="numeric"
              value={pokok}
              onChange={(e) => setPokok(ribuan(e.target.value))}
              placeholder="75.000.000"
              className={inputCls}
            />
          </Field>

          <Field
            label="Suku bunga flat per tahun (%)"
            hint={
              angka(bungaTahun) > 0
                ? `Per bulan otomatis ${persen(angka(bungaTahun) / 100 / 12)} (per tahun ÷ 12)`
                : "Contoh: 11,52"
            }
          >
            <input
              inputMode="decimal"
              value={bungaTahun}
              onChange={(e) =>
                setBungaTahun(e.target.value.replace(/[^\d,.]/g, ""))
              }
              placeholder="11,52"
              className={inputCls}
            />
          </Field>

          <Field label="Jangka waktu (bulan)">
            <input
              inputMode="numeric"
              value={tenor}
              onChange={(e) => setTenor(e.target.value.replace(/\D/g, ""))}
              placeholder="60"
              className={inputCls}
            />
          </Field>

          <Field
            label="Tanggal angsuran pertama"
            hint={
              tglPertama
                ? `Angsuran tiap tanggal ${Number(tglPertama.split("-")[2])}`
                : undefined
            }
          >
            <input
              type="date"
              value={tglPertama}
              onChange={(e) => setTglPertama(e.target.value)}
              className={inputCls}
            />
          </Field>

          <Field label="Tabungan TRM per bulan (Rp)">
            <input
              value=""
              disabled
              readOnly
              placeholder="Tidak diisi"
              className={`${inputCls} cursor-not-allowed bg-zinc-100 text-zinc-400 placeholder:text-zinc-400`}
            />
          </Field>

          <Field label="Kantor">
            <input
              value={kcp}
              onChange={(e) => setKcp(e.target.value)}
              className={inputCls}
            />
          </Field>

          <Field
            label="Nama penandatangan"
            hint={
              unitKey
                ? `Mengikuti unit aktif (${unitKey === "JKK1" ? "Kuamang Kuning 1" : "Kuamang Kuning 2"})`
                : "Unit aktif tidak dikenali, isi manual"
            }
          >
            <input
              value={penandatangan}
              onChange={(e) => {
                disentuh.current = true;
                setPenandatangan(e.target.value);
              }}
              className={inputCls}
            />
          </Field>

          <Field label="Jabatan">
            <input
              value={jabatan}
              onChange={(e) => {
                disentuh.current = true;
                setJabatan(e.target.value);
              }}
              className={inputCls}
            />
          </Field>

          <label className="flex min-h-12 items-center gap-3 self-end rounded-xl border border-zinc-200 px-3 text-sm font-semibold text-zinc-700">
            <input
              type="checkbox"
              checked={tampilDebitur}
              onChange={(e) => setTampilDebitur(e.target.checked)}
              className="h-5 w-5 accent-blue-700"
            />
            Tambahkan kolom tanda tangan debitur
          </label>
        </div>

        <button
          type="button"
          onClick={reset}
          className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-zinc-200 px-3 text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
        >
          <RotateCcw className="h-4 w-4" />
          Kosongkan
        </button>
      </section>

      {!d ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-12 text-center text-sm text-zinc-500">
          Isi pinjaman pokok, bunga, dan jangka waktu untuk melihat jadwal
          angsuran.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={unduhPdf}
              disabled={Boolean(sibuk)}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white transition hover:bg-blue-800 disabled:opacity-60"
            >
              {sibuk === "pdf" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              Unduh PDF
            </button>

            <button
              type="button"
              onClick={unduhExcel}
              disabled={Boolean(sibuk)}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-bold text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-60"
            >
              {sibuk === "xlsx" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              Unduh Excel
            </button>
          </div>

          {info && (
            <p
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                info.ok
                  ? "border-green-200 bg-green-50 text-green-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {info.text}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 sm:hidden">
            <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs font-semibold">
              {[
                ["fit", "Sesuai layar"],
                ["asli", "Ukuran asli"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setModeLihat(key)}
                  aria-pressed={modeLihat === key}
                  className={`rounded-md px-3 py-1.5 transition ${
                    modeLihat === key
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {modeLihat === "asli" && (
              <span className="text-[11px] text-zinc-400">Geser ke samping</span>
            )}
          </div>

          {/* Pratinjau seperti template */}
          <div
            ref={kotakLihat}
            className="max-h-[80vh] overflow-auto rounded-2xl border border-zinc-200 bg-zinc-100 p-2 sm:p-5"
          >
            <div
              className={`mx-auto bg-white p-5 text-[11px] text-black shadow sm:min-w-[560px] sm:max-w-[780px] sm:p-8 ${
                modeLihat === "asli"
                  ? "max-sm:w-[780px] max-sm:min-w-[780px]"
                  : "max-sm:w-[560px] max-sm:min-w-[560px]"
              }`}
              style={{
                fontFamily: "Arial, Helvetica, sans-serif",
                ...(skala < 1 ? { zoom: skala } : {}),
              }}
            >
              <div className="flex justify-end">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={LOGO_MANDIRI}
                  alt="Logo Bank Mandiri"
                  className="h-9 w-auto sm:h-11"
                />
              </div>

              <h3 className="mb-4 mt-3 text-center text-base font-bold">
                JADWAL ANGSURAN
              </h3>

              <div className="grid grid-cols-2 border border-zinc-600">
                <div className="border-r border-zinc-600">
                  {[
                    ["Nama Debitur", d.nama, ""],
                    ["Suku Bunga flat", persen(d.rate), "per bulan flat"],
                    ["Jangka Waktu", String(d.tenor), "bulan"],
                    ["Tanggal Angsuran", d.hari ?? "", ""],
                  ].map(([k, v, u]) => (
                    <div
                      key={k}
                      className="grid grid-cols-[auto_1fr_5.5rem] gap-x-2 border-b border-zinc-600 px-2 py-1 last:border-b-0"
                    >
                      <span>{k}</span>
                      <span className="break-words text-right font-bold">{v}</span>
                      <span>{u}</span>
                    </div>
                  ))}
                </div>

                <div>
                  {[
                    ["Pinjaman Pokok", uang(d.pokok), false],
                    ["Angsuran/bulan", uang(d.angs), true],
                    ["Tabungan TRM", d.tabungan > 0 ? uang(d.tabungan) : "", false],
                    ["TOTAL /bulan", uang(d.total), true],
                  ].map(([k, v, b], i) => (
                    <div
                      key={k}
                      className="flex justify-between gap-2 border-b border-zinc-600 px-2 py-1 last:border-b-0"
                    >
                      <span className={i === 3 ? "font-bold" : ""}>{k}</span>
                      <span className={`${b ? "font-bold" : ""} ${i === 3 ? "text-[13px]" : ""}`}>
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <table className="mt-4 w-full border-collapse text-[10px]">
                <thead>
                  <tr>
                    {[
                      ["Angsuran", "ke"],
                      ["Tanggal", "Angsuran"],
                      ["Pokok", "Rp"],
                      ["Jumlah Angsuran", "Rp"],
                      ["Angsuran Pokok", "Rp"],
                      ["Angsuran Bunga", "Rp"],
                      ["Baki Debet", "Rp"],
                    ].map(([a, b]) => (
                      <th
                        key={a}
                        className="border border-zinc-600 px-1 py-1 text-center text-[9px] font-normal"
                      >
                        {a}
                        <br />
                        {b}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-zinc-600 px-1 py-0.5 text-center">0</td>
                    <td className="border border-zinc-600" />
                    <td className="border border-zinc-600 px-1 py-0.5 text-right">
                      {uang(d.pokok)}
                    </td>
                    <td className="border border-zinc-600" />
                    <td className="border border-zinc-600" />
                    <td className="border border-zinc-600" />
                    <td className="border border-zinc-600 px-1 py-0.5 text-right">
                      {uang(d.pokok)}
                    </td>
                  </tr>
                  {d.rows.map((r) => (
                    <tr key={r.ke}>
                      <td className="border border-zinc-600 px-1 py-0.5 text-center">{r.ke}</td>
                      <td className="border border-zinc-600 px-1 py-0.5 text-center">
                        {tglPendek(r.tgl)}
                      </td>
                      <td className="border border-zinc-600 px-1 py-0.5 text-right">{uang(r.awal)}</td>
                      <td className="border border-zinc-600 px-1 py-0.5 text-right">{uang(r.jumlah)}</td>
                      <td className="border border-zinc-600 px-1 py-0.5 text-right">{uang(r.pokok)}</td>
                      <td className="border border-zinc-600 px-1 py-0.5 text-right">{uang(r.bunga)}</td>
                      <td className="border border-zinc-600 px-1 py-0.5 text-right">{uang(r.baki)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-5 space-y-1">
                <p>Angsuran sudah ada tiga hari sebelum jatuh tempo</p>
                <p className="pt-3">PT. Bank Mandiri (Persero) Tbk</p>
                <div className="grid grid-cols-2 gap-4">
                  <p>{d.kcp}</p>
                  <p>{d.tampilDebitur ? "Debitur" : ""}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="pt-14">
                    <p className="font-bold">{d.penandatangan}</p>
                    <p>{d.jabatan}</p>
                  </div>
                  {d.tampilDebitur && (
                    <div className="pt-14">
                      <p className="font-bold">{d.nama}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {pkBuka && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPkBuka(false);
          }}
        >
          <LapisKembali tutup={() => setPkBuka(false)} />
          <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-4">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-zinc-900">
                  Pilih data dari Database PK
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Hanya pinjaman KUM yang sudah adendum (1 sampai 5)
                  {unitKey ? `, unit ${unitKey === "JKK1" ? "Kuamang Kuning 1" : "Kuamang Kuning 2"}` : ""}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPkBuka(false)}
                aria-label="Tutup"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-zinc-100 p-3">
              <div className="relative">
                <Search className="absolute left-3 top-3.5 h-4 w-4 text-zinc-400" />
                <input
                  value={pkCari}
                  onChange={(e) => setPkCari(e.target.value)}
                  placeholder="Cari nama, nomor PK, atau rekening"
                  className="h-11 w-full rounded-xl border border-zinc-200 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {pkMuat ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-500">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Memuat data PK...
                </div>
              ) : pkError ? (
                <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {pkError}
                </p>
              ) : pkTampil.length === 0 ? (
                <p className="py-12 text-center text-sm text-zinc-500">
                  {pkDaftar.length === 0
                    ? "Belum ada PK KUM dengan adendum pada unit ini."
                    : "Tidak ada yang cocok dengan pencarian."}
                </p>
              ) : (
                <ul className="space-y-2">
                  {pkTampil.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => pilihPk(p)}
                        className="w-full rounded-xl border border-zinc-200 bg-white p-3 text-left transition hover:border-blue-300 hover:bg-blue-50 active:bg-blue-50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 break-words text-sm font-bold text-zinc-900">
                            {p.nama_debitur || "-"}
                          </p>
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Adendum {p.addendum_ke}
                          </span>
                        </div>
                        <p className="mt-1 break-all text-[11px] text-zinc-500">
                          {p.nomor_pk || "Nomor PK belum ada"}
                        </p>
                        <p className="mt-1 text-xs text-zinc-700">
                          Rp {uang(p.limit_kredit)} · {p.jangka_waktu || "-"} bulan
                          {Number(p.bunga_per_tahun) > 0
                            ? ` · ${persen(Number(p.bunga_per_tahun) / 100)} per tahun`
                            : ""}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
