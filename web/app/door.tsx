import {LanguageButton} from "./(app)/nav";
import type { ReactNode } from "react";
import { Brand } from "./ui/icons";
/** Sign-in pages. On a laptop, a drawing of the thing being paid for sits beside the form. */
export const Door = ({ children }: { children: ReactNode }) => <div className="door"><aside aria-hidden="true">
  <svg viewBox="0 0 460 330"><path d="M20 300h420M70 300V130l110-70 110 70v170M290 170h110v130M70 130h220M120 300v-80h50v80M205 215h50v40h-50zM205 155h50v30h-50zM120 155h50v30h-50zM320 200h50v35h-50z" /><path className="dim" d="M70 318h220M70 312v12M290 312v12M290 318h110M400 312v12M420 170v130M414 170h12M414 300h12M50 60v240M44 60h12M44 300h12M180 60H50" /></svg>
  <p>Every payment explained, site by site.</p></aside><main><div className="door-top"><Brand /><LanguageButton /></div>{children}</main></div>;
