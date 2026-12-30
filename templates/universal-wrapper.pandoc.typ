// Universal Pandoc wrapper for all Typst templates
// This wrapper handles Pandoc's variable substitution and passes them to the actual Typst template

#import "$template_path$": conf, email-block, horizontalrule

// One font stays a string, so templates that only expect a single name keep working
#let font-list(..names) = {
  let names = names.pos()
  if names.len() == 0 { none } else if names.len() == 1 { names.first() } else { names }
}

// Ligatures are set here so that they apply to every template
#set text(
  ligatures: "$ligatures$" != "off",
  discretionary-ligatures: "$discretionary_ligatures$" == "on",
  historical-ligatures: "$historical_ligatures$" == "on",
)
#show raw: set text(
  ligatures: "$code_ligatures$" != "off",
  discretionary-ligatures: false,
  historical-ligatures: false,
)
// Most programming fonts implement their ligatures as contextual alternates
#show raw: set text(..if "$code_ligatures$" == "off" { (features: (calt: 0)) })

#show: doc => conf(
  $if(title)$title: [$title$],$else$title: none,$endif$
  $if(authors)$authors: ($for(authors)$(name: "$authors.name$", email: "$authors.email$", affiliation: "$authors.affiliation$")$sep$, $endfor$),$else$authors: (),$endif$
  $if(date)$date: [$date$],$else$date: none,$endif$
  $if(lang)$lang: "$lang$",$else$lang: "en",$endif$
  $if(region)$region: "$region$",$else$region: "US",$endif$
  $if(paper)$paper: "$paper$",$else$paper: "a4",$endif$
  $if(margin)$margin: (x: $margin.x$, y: $margin.y$),$else$$if(margin_top)$margin: (top: $margin_top$, right: $if(margin_right)$$margin_right$$else$1.5cm$endif$, bottom: $if(margin_bottom)$$margin_bottom$$else$1.5cm$endif$, left: $if(margin_left)$$margin_left$$else$1.5cm$endif$),$else$margin: (x: 1.5cm, y: 1.5cm),$endif$$endif$
  $if(cols)$cols: $cols$,$else$cols: 1,$endif$
  font: ($for(font)$"$font$", $endfor$"Concourse OT 3", "Helvetica Neue", "Arial"),
  $if(fontsize)$fontsize: $fontsize$,$else$fontsize: 11pt,$endif$
  $if(sectionnumbering)$sectionnumbering: "$sectionnumbering$",$else$sectionnumbering: "1.",$endif$
  $if(pagenumbering)$pagenumbering: "$pagenumbering$",$else$pagenumbering: "1",$endif$
  // Support for UI-configurable options
  heading_font: font-list($for(heading_font)$"$heading_font$", $endfor$),
  monospace_font: font-list($for(monospace_font)$"$monospace_font$", $endfor$),
  $if(margin_top)$margin_top: $margin_top$,$else$margin_top: none,$endif$
  $if(margin_right)$margin_right: $margin_right$,$else$margin_right: none,$endif$
  $if(margin_bottom)$margin_bottom: $margin_bottom$,$else$margin_bottom: none,$endif$
  $if(margin_left)$margin_left: $margin_left$,$else$margin_left: none,$endif$
  $if(orientation)$orientation: "$orientation$",$else$orientation: "portrait",$endif$
  export_format: "$if(export_format)$$export_format$$else$standard$endif$",
  [$body$]
)