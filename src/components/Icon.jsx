import * as Icons from "lucide-react";

/** Render a lucide icon by its export name (names are stored in the catalog). */
export default function Icon({ name, size = 16, ...rest }) {
  const C = Icons[name] || Icons.MapPin;
  return <C size={size} {...rest} />;
}
