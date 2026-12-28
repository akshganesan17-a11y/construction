const P = {
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z", payments: "M7 4v15M7 19l-3-3M7 19l3-3M17 20V5M17 5l-3 3M17 5l3 3", cash: "M3 7h18v11H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6.5 10.5v4M17.5 10.5v4",
  bills: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", sites: "M4 20h16M6 20V9l6-4v15M12 9h6v11M9 11v1M9 15v1M15 13v1M15 16v1", report: "M5 20V10M12 20V4M19 20v-7",
  upload: "M12 16V5M8 9l4-4 4 4M5 15v5h14v-5", history: "M12 7v5l3 2M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4",
  setup: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5", user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 20c.6-3.6 3.4-5 7-5s6.4 1.4 7 5",
  next: "M9 5l7 7-7 7", mic: "M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3M6 11a6 6 0 0 0 12 0M12 17v4", stop: "M7 7h10v10H7z", camera: "M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.500 0 0 1 13 0M16 4.200a3.5 3.500 0 0 1 0 6.600M18 13.800a6.5 6.500 0 0 1 3.500 6.200",
  mail: "M3 6h18v13H3zM3 7l9 7 9-7",
  plus: "M12 5v14M5 12h14", close: "M6 6l12 12M18 6 6 18", check: "M5 12.500l4.5 4.500L19 7.5", alert: "M12 8v5M12 16.500v.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18", filter: "M4 7h16M7 12h10M10 17h4", file: "M7 3h7l4 4v14H7zM14 3v4h4", out: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
};
export type IconName = keyof typeof P;
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={P[name]} /></svg>;
export const Brand = () => <span className="brand"><svg className="icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 28V13l8-6v21M12 28V4h9v24M21 13h7v15M2 28h28" /></svg>Site Money</span>;
