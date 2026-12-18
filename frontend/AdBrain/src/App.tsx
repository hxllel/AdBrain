import { Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth } from "./components/Layout";
import { Login, Registro } from "./pages/Auth";
import Inicio from "./pages/Inicio";
import NuevoNegocio from "./pages/NuevoNegocio";
import Productos from "./pages/Productos";
import CrearAnuncio from "./pages/CrearAnuncio";
import { DetalleAnuncio, ListaAnuncios } from "./pages/Anuncios";
import KitMarca from "./pages/KitMarca";
import Redes from "./pages/Redes";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/registro" element={<Registro />} />
      <Route element={<RequireAuth />}>
        <Route path="/inicio" element={<Inicio />} />
        <Route path="/negocio/nuevo" element={<NuevoNegocio />} />
        <Route path="/productos" element={<Productos />} />
        <Route path="/crear" element={<CrearAnuncio />} />
        <Route path="/anuncios" element={<ListaAnuncios />} />
        <Route path="/anuncios/:id" element={<DetalleAnuncio />} />
        <Route path="/marca" element={<KitMarca />} />
        <Route path="/redes" element={<Redes />} />
      </Route>
      <Route path="*" element={<Navigate to="/inicio" replace />} />
    </Routes>
  );
}
