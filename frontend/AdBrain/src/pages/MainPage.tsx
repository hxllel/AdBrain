import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import "./MainPage.css"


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
        <div className="main-page-container">
            <div className="login-container">
                <div className="login-header">
                    <h1 className="title">Mis Empresas</h1>
                    <p className="subtitle">Gestiona tus empresas y productos</p>
                </div>

                <div className="card">
                    <div style={{ marginBottom: "1.5rem" }}>
                        <Link to="/CrearEmpresa" className="btn-link">+ Crear Empresa</Link>
                    </div>

                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                            <tr style={{ borderBottom: "2px solid var(--border)" }}>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Nombre</th>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Descripción</th>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Giro</th>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>País</th>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {empresas.map((empresa) => (
                                <tr key={empresa.id} style={{ borderBottom: "1px solid var(--border)" }}>
                                    <td style={{ padding: "1rem" }}>{empresa.nombre}</td>
                                    <td style={{ padding: "1rem" }}>{empresa.descripcion}</td>
                                    <td style={{ padding: "1rem" }}>{empresa.giro}</td>
                                    <td style={{ padding: "1rem" }}>{empresa.pais}</td>
                                    <td style={{ padding: "1rem" }}>
                                        <Link to={`/Productos/${empresa.id}`} className="btn-link" style={{ marginRight: "0.5rem", fontSize: "0.9rem" }}>Gestionar</Link>
                                        <button style={{ padding: "0.5rem 1rem", background: "var(--danger)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>Eliminar</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}