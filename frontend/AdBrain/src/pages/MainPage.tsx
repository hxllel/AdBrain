import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import "./MainPage.css"

interface Empresa {
    id: string;
    nombre: string;
    descripcion: string;
    giro: string;
    pais: string;
    telefono_celular: string;
    calle: string;
    numero_exterior: number;
    numero_interior: number;
    colonia: string;
    municipio: string;
    estado: string;
}

export default function MainPage(){

    const API = "http://localhost:3000";
    const [empresas, setEmpresas] = useState<Empresa[]>([]);
    const [editandoId, setEditandoId] = useState<string | null>(null);
    const [formData, setFormData] = useState<Partial<Empresa>>({});

    useEffect(() => {
        cargarEmpresas();
    }, []);

    const cargarEmpresas = async () => {
        try {
            const res = await fetch(`${API}/Empresas/`, {credentials: "include"});
            const data = await res.json();
            setEmpresas(data.empresas);
        } catch (error) {
            console.error("Error al cargar empresas:", error);
            alert("Error al cargar empresas");
        }
    };

    const handleEliminar = async (empresaId: string) => {
        if (!window.confirm("¿Estás seguro de que deseas eliminar esta empresa y todos sus productos?")) {
            return;
        }

        try {
            const res = await fetch(`${API}/Empresa/${empresaId}`, {
                method: "DELETE",
                credentials: "include"
            });

            console.log("DELETE Empresa Response status:", res.status);
            
            if (!res.ok && res.status !== 401 && res.status !== 403 && res.status !== 404 && res.status !== 500) {
                throw new Error(`HTTP Error: ${res.status}`);
            }

            const data = await res.json();
            console.log("DELETE Empresa Response data:", data);

            if (data.success) {
                setEmpresas(empresas.filter(e => e.id !== empresaId));
                alert("Empresa eliminada exitosamente");
            } else {
                alert(data.error || "Error al eliminar empresa");
            }
        } catch (error) {
            console.error("Error al eliminar empresa:", error);
            alert(`Error al eliminar: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const handleEditarClick = (empresa: Empresa) => {
        setEditandoId(empresa.id);
        setFormData(empresa);
    };

    const handleCancelarEdicion = () => {
        setEditandoId(null);
        setFormData({});
    };

    const handleGuardarEdicion = async (empresaId: string) => {
        try {
            const res = await fetch(`${API}/Empresa/${empresaId}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify(formData)
            });

            console.log("PUT Empresa Response status:", res.status);
            
            if (!res.ok && res.status !== 401 && res.status !== 403 && res.status !== 404 && res.status !== 500) {
                throw new Error(`HTTP Error: ${res.status}`);
            }

            const data = await res.json();
            console.log("PUT Empresa Response data:", data);

            if (data.success) {
                const empresasActualizadas = empresas.map(e => 
                    e.id === empresaId ? { ...e, ...formData } : e
                );
                setEmpresas(empresasActualizadas);
                setEditandoId(null);
                setFormData({});
                alert("Empresa actualizada exitosamente");
            } else {
                alert(data.error || "Error al actualizar empresa");
            }
        } catch (error) {
            console.error("Error al actualizar empresa:", error);
            alert(`Error al actualizar: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const handleInputChange = (campo: keyof Empresa, valor: any) => {
        setFormData({
            ...formData,
            [campo]: valor
        });
    };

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

                    {editandoId ? (
                        <div style={{ background: "var(--secondary)", padding: "1.5rem", borderRadius: "8px", marginBottom: "1.5rem" }}>
                            <h2 style={{ marginTop: "0", marginBottom: "1rem" }}>Editar Empresa</h2>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                                <div>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>Nombre</label>
                                    <input
                                        type="text"
                                        value={formData.nombre || ""}
                                        onChange={(e) => handleInputChange("nombre", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>Teléfono</label>
                                    <input
                                        type="text"
                                        value={formData.telefono_celular || ""}
                                        onChange={(e) => handleInputChange("telefono_celular", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>Calle</label>
                                    <input
                                        type="text"
                                        value={formData.calle || ""}
                                        onChange={(e) => handleInputChange("calle", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>Colonia</label>
                                    <input
                                        type="text"
                                        value={formData.colonia || ""}
                                        onChange={(e) => handleInputChange("colonia", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>Municipio</label>
                                    <input
                                        type="text"
                                        value={formData.municipio || ""}
                                        onChange={(e) => handleInputChange("municipio", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>Estado</label>
                                    <input
                                        type="text"
                                        value={formData.estado || ""}
                                        onChange={(e) => handleInputChange("estado", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>País</label>
                                    <input
                                        type="text"
                                        value={formData.pais || ""}
                                        onChange={(e) => handleInputChange("pais", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>Giro</label>
                                    <input
                                        type="text"
                                        value={formData.giro || ""}
                                        onChange={(e) => handleInputChange("giro", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                                <div style={{ gridColumn: "1 / -1" }}>
                                    <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600" }}>Descripción</label>
                                    <input
                                        type="text"
                                        value={formData.descripcion || ""}
                                        onChange={(e) => handleInputChange("descripcion", e.target.value)}
                                        style={{ width: "100%", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "4px", boxSizing: "border-box" }}
                                    />
                                </div>
                            </div>
                            <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem" }}>
                                <button 
                                    onClick={() => handleGuardarEdicion(editandoId)}
                                    style={{ padding: "0.5rem 1.5rem", background: "var(--primary)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
                                >
                                    Guardar
                                </button>
                                <button 
                                    onClick={handleCancelarEdicion}
                                    style={{ padding: "0.5rem 1.5rem", background: "var(--muted)", color: "var(--foreground)", border: "none", borderRadius: "6px", cursor: "pointer" }}
                                >
                                    Cancelar
                                </button>
                            </div>
                        </div>
                    ) : null}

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
                                        <button 
                                            onClick={() => handleEditarClick(empresa)}
                                            style={{ padding: "0.5rem 1rem", background: "var(--primary)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "0.5rem" }}
                                        >
                                            Editar
                                        </button>
                                        <button 
                                            onClick={() => handleEliminar(empresa.id)}
                                            style={{ padding: "0.5rem 1rem", background: "var(--danger)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
                                        >
                                            Eliminar
                                        </button>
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