"use client";
/**
 * Les écrans d'après l'envoi, habillés pour LuxPrint. Le comportement vient de
 * `@luxflow/contacts/client` (« reçue » seulement quand le serveur a écrit la demande) ; ce fichier
 * ne pose que la marque du site : le picto, l'adresse de secours, la classe `lfx-form-etat`.
 */
import type { ReactNode } from "react";
import { DemandeEnErreur as EnErreur, DemandeRecue as Recue } from "@luxflow/contacts/client";
import { site } from "@/lib/contenu";
import { Enveloppe } from "./Pictos";

interface Textes { titre: string; texte: string }
const picto = <Enveloppe className="icon-md" />;

export function DemandeRecue({ textes, children }: { textes: Textes; children?: ReactNode }) {
  return <Recue className="lfx-form-etat" picto={picto} titre={textes.titre} texte={textes.texte}>{children}</Recue>;
}

export function DemandeEnErreur({ textes, children }: { textes: Textes; children?: ReactNode }) {
  return <EnErreur className="lfx-form-etat" picto={picto} titre={textes.titre} texte={textes.texte} email={site.email}>{children}</EnErreur>;
}
