import { useEffect, useState } from "react"
import { Link } from "react-router-dom"

interface Empresa {
    id: string;
    nombre: string;
    giro: string;
    descripcion: string;
    pais : string;
}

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
        <div>
            <h1>Empresas registradas al usuario</h1>

            <div>
                <Link to = "/CrearEmpresa">Crear Empresa</Link>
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