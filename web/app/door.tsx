import type { ReactNode } from "react";
import { Brand } from "./icons";
/** Sign-in pages: a blueprint of the thing being paid for beside the form. */
export const Door = ({ children }: { children: ReactNode }) => <div className="door"><section aria-hidden="true"><Brand />
  <svg viewBox="0 0 460 330" className="plan"><path d="M20 300h420M70 300V130l110-70 110 70v170M290 170h110v130M70 130h220M120 300v-80h50v80M205 215h50v40h-50zM205 155h50v30h-50zM120 155h50v30h-50zM320 200h50v35h-50z" /><path className="dim" d="M70 318h220M70 312v12M290 312v12M290 318h110M400 312v12M420 170v130M414 170h12M414 300h12M50 60v240M44 60h12M44 300h12M180 60H50" /></svg>
  <p>Every payment explained,<br />site by site.</p></section><main>{children}</main></div>;
