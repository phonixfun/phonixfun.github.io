import { createContext, useContext } from "react";
export interface GraphicsState { ready: boolean; required: boolean; noticeHeight: number; }
export const GraphicsContext = createContext<GraphicsState>({ ready: false, required: true, noticeHeight: 0 });
export const useGraphics = () => useContext(GraphicsContext);
