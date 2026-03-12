import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
<<<<<<< HEAD
import "./MainPage.css"
=======

interface Empresa {
    id: string;
    nombre: string;
    giro: string;
    descripcion: string;
    pais : string;
}
>>>>>>> 8e421fcb3e3a4f45355a475d268a8835d2b23ebc

export default function MainPage(){

    const API = "http://localhost:3000";
    const [empresas, setEmpresas] = useState<Empresa[]>([]);

    useEffect(() => {
        fetch(`${API}/Empresas/`, {credentials: "include"})
            .then((res) => res.json())
            .then((data) =>{
                setEmpresas(data.empresas);
            })
    }, []);

    return(
<<<<<<< HEAD
        <div className="main-page-container">
            <h1>Main Page</h1>
=======
        <div>
            <h1>Empresas registradas al usuario</h1>
>>>>>>> 8e421fcb3e3a4f45355a475d268a8835d2b23ebc

            <div>
                <Link to="/CrearEmpresa" className="btn-link">Crear Empresa</Link>
            </div>

            <table>
                <thead>
                    <tr>
                        <th>Nombre</th>
                        <th>Descripción</th>
                        <th>Giro</th>
                        <th>Pais</th>
                        <th>Acciones</th>
                    </tr>
                </thead>
                <tbody>
                    {empresas.map((empresa) => (
                        <tr key={empresa.id}>
                            <td>{empresa.nombre}</td>
                            <td>{empresa.descripcion}</td>
                            <td>{empresa.giro}</td>
                            <td>{empresa.pais}</td>
                            <td>
                                <div><Link to = {`/Productos/${empresa.id}`} >Gestionar</Link></div>
                                <button>Eliminar</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}