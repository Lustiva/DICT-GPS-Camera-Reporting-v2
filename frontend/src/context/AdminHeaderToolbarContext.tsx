import { createContext } from "react";

/** Target node in `AdminLayout` header for dashboard toolbar (download / print / notifications). */
export const AdminHeaderToolbarContext = createContext<HTMLDivElement | null>(null);
