import { Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import IniciarSesion from "./pages/IniciarSesion";
import MainPage from "./pages/MainPage";
import Registrarse from "./pages/Registrarse";
import CrearEmpresa from "./pages/CrearEmpresa";
import Productos from "./pages/Productos";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/IniciarSesion" element={<IniciarSesion />} />
      <Route path="/MainPage" element = {<MainPage />} />
      <Route path="/Registrarse" element = {<Registrarse />} />
      <Route path ="/CrearEmpresa" element = {<CrearEmpresa />} />
      <Route path = "/Productos/:id" element = {<Productos />} />
    </Routes>
  );
}

export default App;