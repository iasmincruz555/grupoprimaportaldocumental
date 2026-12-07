/* js/core/icones.js — Ícones SVG próprios (estilo linha), substitutos locais do lucide-react. */
/* =========================================================================
   ÍCONES — substitutos locais (SVG próprios, estilo linha) para os ícones
   originalmente importados de "lucide-react". Nenhum arquivo de terceiros
   é carregado; cada ícone é desenhado com primitivas SVG simples.
   ========================================================================= */ function Icon({
  children,
  size = 24,
  color = "currentColor",
  strokeWidth = 2,
  style,
  className,
}) {
  return /*#__PURE__*/ React.createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: color,
      strokeWidth: strokeWidth,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      style: style,
      className: className,
    },
    children,
  );
}
const Building2 = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", { d: "M4 21V7l8-4v18" }),
    /*#__PURE__*/ React.createElement("path", { d: "M12 21V11l8 3v7" }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "2",
      y1: "21",
      x2: "22",
      y2: "21",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "7",
      y1: "10",
      x2: "7",
      y2: "10.01",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "7",
      y1: "14",
      x2: "7",
      y2: "14.01",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "7",
      y1: "18",
      x2: "7",
      y2: "18.01",
    }),
  );
const Banknote = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("rect", { x: "2", y: "6", width: "20", height: "12", rx: "2" }),
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "2.5" }),
    /*#__PURE__*/ React.createElement("line", { x1: "6", y1: "12", x2: "6", y2: "12.01" }),
    /*#__PURE__*/ React.createElement("line", { x1: "18", y1: "12", x2: "18", y2: "12.01" }),
  );
const FileText = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z",
    }),
    /*#__PURE__*/ React.createElement("polyline", { points: "14 2 14 8 20 8" }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "8",
      y1: "13",
      x2: "16",
      y2: "13",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "8",
      y1: "17",
      x2: "14",
      y2: "17",
    }),
  );
const Search = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "11", cy: "11", r: "7" }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "21",
      y1: "21",
      x2: "16.65",
      y2: "16.65",
    }),
  );
const AlertTriangle = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", { d: "M12 2 2 20h20z" }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "12",
      y1: "9",
      x2: "12",
      y2: "14",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "12",
      y1: "17",
      x2: "12",
      y2: "17.02",
    }),
  );
const CheckCircle2 = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "9" }),
    /*#__PURE__*/ React.createElement("polyline", {
      points: "8 12 11 15 16 9",
    }),
  );
const Clock = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "9" }),
    /*#__PURE__*/ React.createElement("polyline", {
      points: "12 7 12 12 15.5 13.5",
    }),
  );
const HelpCircle = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "9" }),
    /*#__PURE__*/ React.createElement(
      "text",
      {
        x: "12",
        y: "15.5",
        textAnchor: "middle",
        fontSize: "9.5",
        fontWeight: "700",
        fill: p.color || "currentColor",
        stroke: "none",
      },
      "?",
    ),
  );
const Package = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("polygon", {
      points: "12 2 21 7 21 17 12 22 3 17 3 7",
    }),
    /*#__PURE__*/ React.createElement("polyline", { points: "3 7 12 12 21 7" }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "12",
      y1: "12",
      x2: "12",
      y2: "22",
    }),
  );
const MessageSquare = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("rect", {
      x: "3",
      y: "4",
      width: "18",
      height: "13",
      rx: "2",
    }),
    /*#__PURE__*/ React.createElement("polyline", {
      points: "7 17 7 21 11 17",
    }),
  );
const ChevronRight = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("polyline", { points: "9 6 15 12 9 18" }),
  );
const ChevronLeft = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("polyline", {
      points: "15 6 9 12 15 18",
    }),
  );
const ChevronDown = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("polyline", { points: "6 9 12 15 18 9" }),
  );
const MapPin = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M12 21s7-6.7 7-11.5A7 7 0 0 0 5 9.5C5 14.3 12 21 12 21z",
    }),
    /*#__PURE__*/ React.createElement("circle", {
      cx: "12",
      cy: "9.5",
      r: "2.4",
    }),
  );
const Mail = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("rect", {
      x: "2",
      y: "4",
      width: "20",
      height: "16",
      rx: "2",
    }),
    /*#__PURE__*/ React.createElement("polyline", { points: "2 6 12 13 22 6" }),
  );
const Phone = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1.5 1.5 0 0 1 1.6-.36c1.3.44 2.7.66 4.1.66A1.5 1.5 0 0 1 22.5 17v3.5A1.5 1.5 0 0 1 21 22 19 19 0 0 1 2 3a1.5 1.5 0 0 1 1.5-1.5H7a1.5 1.5 0 0 1 1.5 1.5c0 1.4.22 2.8.66 4.1a1.5 1.5 0 0 1-.36 1.6z",
    }),
  );
const Calendar = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("rect", {
      x: "3",
      y: "4",
      width: "18",
      height: "18",
      rx: "2",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "16",
      y1: "2",
      x2: "16",
      y2: "6",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "8",
      y1: "2",
      x2: "8",
      y2: "6",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "3",
      y1: "10",
      x2: "21",
      y2: "10",
    }),
  );
const X = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("line", {
      x1: "18",
      y1: "6",
      x2: "6",
      y2: "18",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "6",
      y1: "6",
      x2: "18",
      y2: "18",
    }),
  );
const Send = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("line", {
      x1: "22",
      y1: "2",
      x2: "11",
      y2: "13",
    }),
    /*#__PURE__*/ React.createElement("polygon", {
      points: "22 2 15 22 11 13 2 9 22 2",
    }),
  );
const LayoutDashboard = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("rect", {
      x: "3",
      y: "3",
      width: "8",
      height: "8",
      rx: "1",
    }),
    /*#__PURE__*/ React.createElement("rect", {
      x: "13",
      y: "3",
      width: "8",
      height: "5",
      rx: "1",
    }),
    /*#__PURE__*/ React.createElement("rect", {
      x: "13",
      y: "10",
      width: "8",
      height: "11",
      rx: "1",
    }),
    /*#__PURE__*/ React.createElement("rect", {
      x: "3",
      y: "13",
      width: "8",
      height: "8",
      rx: "1",
    }),
  );
const FolderOpen = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M3 8.5A2 2 0 0 1 5 6.5h4l2 2h8a2 2 0 0 1 2 2v.5H3z",
    }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M3.3 9.5 21 9.5 19.3 19a2 2 0 0 1-2 1.7H6.7a2 2 0 0 1-2-1.7z",
    }),
  );
const ShieldCheck = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
    }),
    /*#__PURE__*/ React.createElement("polyline", {
      points: "9 12 11.5 14.5 15.5 9.5",
    }),
  );
const UploadCloud = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", { d: "M16 16.5 12 12l-4 4.5" }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "12",
      y1: "12",
      x2: "12",
      y2: "21",
    }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M20.4 18.5A4.6 4.6 0 0 0 19 9.6a6 6 0 0 0-11.6-1.9A5 5 0 0 0 6 17.5",
    }),
  );
const CircleDot = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "9" }),
    /*#__PURE__*/ React.createElement("circle", {
      cx: "12",
      cy: "12",
      r: "2",
      fill: p.color || "currentColor",
      stroke: "none",
    }),
  );
const ArrowLeft = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("line", {
      x1: "19",
      y1: "12",
      x2: "5",
      y2: "12",
    }),
    /*#__PURE__*/ React.createElement("polyline", {
      points: "12 19 5 12 12 5",
    }),
  );
const Sparkles = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M12 3l1.6 4.7L18.3 9l-4.7 1.6L12 15.3l-1.6-4.7L5.7 9l4.7-1.6z",
    }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M19 15l0.8 2.2L22 18l-2.2 0.8L19 21l-0.8-2.2L16 18l2.2-0.8z",
    }),
  );
const FileSearch = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h6.5",
    }),
    /*#__PURE__*/ React.createElement("polyline", { points: "14 2 14 8 20 8" }),
    /*#__PURE__*/ React.createElement("circle", {
      cx: "16.2",
      cy: "17.2",
      r: "2.4",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "18",
      y1: "19",
      x2: "19.8",
      y2: "20.8",
    }),
  );
const Download = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("line", {
      x1: "12",
      y1: "3",
      x2: "12",
      y2: "15",
    }),
    /*#__PURE__*/ React.createElement("polyline", {
      points: "7 11 12 16 17 11",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "4",
      y1: "20",
      x2: "20",
      y2: "20",
    }),
  );
const FolderArchive = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M3 7.5A2 2 0 0 1 5 5.5h4l2 2h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
    }),
    /*#__PURE__*/ React.createElement("rect", {
      x: "10.5",
      y: "10.2",
      width: "3",
      height: "6",
      rx: "0.6",
    }),
  );
const Loader2 = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M21 12a9 9 0 1 1-3.5-7.1",
    }),
  );
/* Sun/Moon — usados só no botão de modo noturno da barra lateral
   (pedido explícito da Iasmin, 2026-09-24). */
const Sun = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "4" }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41",
    }),
  );
const Moon = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
    }),
  );
const XCircle = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "9" }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "15",
      y1: "9",
      x2: "9",
      y2: "15",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "9",
      y1: "9",
      x2: "15",
      y2: "15",
    }),
  );
const Eye = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z",
    }),
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "3" }),
  );
const EyeOff = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M3 12s3.6-6.5 9-6.5c1.9 0 3.5.5 4.8 1.2M21 12s-1.5 2.6-3.9 4.3M9.7 9.6a3 3 0 0 0 4.1 4.1",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "2",
      y1: "2",
      x2: "22",
      y2: "22",
    }),
  );
const Plus = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("line", {
      x1: "12",
      y1: "5",
      x2: "12",
      y2: "19",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "5",
      y1: "12",
      x2: "19",
      y2: "12",
    }),
  );
const AlertOctagon = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("polygon", {
      points: "8 2 16 2 22 8 22 16 16 22 8 22 2 16 2 8",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "12",
      y1: "8",
      x2: "12",
      y2: "13",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "12",
      y1: "16.2",
      x2: "12",
      y2: "16.22",
    }),
  );
const GitCompare = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "6", cy: "6", r: "2.2" }),
    /*#__PURE__*/ React.createElement("circle", {
      cx: "18",
      cy: "18",
      r: "2.2",
    }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M6 8.2V11a4 4 0 0 0 4 4h4",
    }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M18 15.8V13a4 4 0 0 0-4-4h-4",
    }),
  );
const Menu = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("line", {
      x1: "4",
      y1: "6",
      x2: "20",
      y2: "6",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "4",
      y1: "12",
      x2: "20",
      y2: "12",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "4",
      y1: "18",
      x2: "20",
      y2: "18",
    }),
  );
const SlidersHorizontal = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("line", {
      x1: "4",
      y1: "6",
      x2: "20",
      y2: "6",
    }),
    /*#__PURE__*/ React.createElement("circle", {
      cx: "9",
      cy: "6",
      r: "1.7",
      fill: p.color || "currentColor",
      stroke: "none",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "4",
      y1: "12",
      x2: "20",
      y2: "12",
    }),
    /*#__PURE__*/ React.createElement("circle", {
      cx: "15",
      cy: "12",
      r: "1.7",
      fill: p.color || "currentColor",
      stroke: "none",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "4",
      y1: "18",
      x2: "20",
      y2: "18",
    }),
    /*#__PURE__*/ React.createElement("circle", {
      cx: "7",
      cy: "18",
      r: "1.7",
      fill: p.color || "currentColor",
      stroke: "none",
    }),
  );
const LogOut = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4",
    }),
    /*#__PURE__*/ React.createElement("polyline", {
      points: "16 17 21 12 16 7",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "21",
      y1: "12",
      x2: "9",
      y2: "12",
    }),
  );
const LifeBuoy = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "12", cy: "12", r: "9" }),
    /*#__PURE__*/ React.createElement("circle", {
      cx: "12",
      cy: "12",
      r: "3.5",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "5.3",
      y1: "5.3",
      x2: "9.1",
      y2: "9.1",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "14.9",
      y1: "14.9",
      x2: "18.7",
      y2: "18.7",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "18.7",
      y1: "5.3",
      x2: "14.9",
      y2: "9.1",
    }),
    /*#__PURE__*/ React.createElement("line", {
      x1: "9.1",
      y1: "14.9",
      x2: "5.3",
      y2: "18.7",
    }),
  );
const Lock = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("rect", {
      x: "4",
      y: "11",
      width: "16",
      height: "9",
      rx: "2",
    }),
    /*#__PURE__*/ React.createElement("path", { d: "M8 11V7a4 4 0 0 1 8 0v4" }),
  );
const Pencil = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", { d: "M12 20h9" }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
    }),
  );
/* Ícone de usuário/perfil minimalista (pedido da Iasmin, 2026-09-25: aba
   "Meu Perfil") — mesmo padrão de composição via <Icon> dos demais acima. */ const UserCircle =
  (p) =>
    /*#__PURE__*/ React.createElement(
      Icon,
      p,
      /*#__PURE__*/ React.createElement("circle", {
        cx: "12",
        cy: "12",
        r: "9",
      }),
      /*#__PURE__*/ React.createElement("circle", {
        cx: "12",
        cy: "10",
        r: "3",
      }),
      /*#__PURE__*/ React.createElement("path", {
        d: "M6.2 18.2a6 6 0 0 1 11.6 0",
      }),
    );
const UserPlus = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("circle", { cx: "9", cy: "8", r: "4" }),
    /*#__PURE__*/ React.createElement("path", { d: "M2 20a7 7 0 0 1 14 0" }),
    /*#__PURE__*/ React.createElement("path", { d: "M18 8v6" }),
    /*#__PURE__*/ React.createElement("path", { d: "M15 11h6" }),
  );
const Trash2 = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", { d: "M3 6h18" }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
    }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6",
    }),
    /*#__PURE__*/ React.createElement("path", { d: "M10 11v6" }),
    /*#__PURE__*/ React.createElement("path", { d: "M14 11v6" }),
  );
const Monitor = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("rect", {
      x: "3",
      y: "4",
      width: "18",
      height: "13",
      rx: "2",
    }),
    /*#__PURE__*/ React.createElement("path", { d: "M8 21h8" }),
    /*#__PURE__*/ React.createElement("path", { d: "M12 17v4" }),
  );
const BellIcon = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", {
      d: "M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6",
    }),
    /*#__PURE__*/ React.createElement("path", {
      d: "M9.5 19a2.5 2.5 0 0 0 5 0",
    }),
  );
