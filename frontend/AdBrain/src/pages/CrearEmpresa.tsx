import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./CrearEmpresa.css";

export default function CrearEmpresa() {

    const [nombre, setNombre] = useState("");
    const [telefonoCelular, setTelefonoCelular] = useState("");
    const [calle, setCalle] = useState("");
    const [numeroExterior, setNumeroExterior] = useState("");
    const [numeroInterior, setNumeroInterior] = useState("");
    const [colonia, setColonia] = useState("");
    const [municipio, setMunicipio] = useState("");
    const [estado, setEstado] = useState("");
    const [pais, setPais] = useState("");
    const [giro, setGiro] = useState("");
    const [descripcion, setDescripcion] = useState("");
    const [error, setError] = useState(false);
    const navigate = useNavigate();


const API = "http://localhost:3000";
    const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();

        // simple front-end validation
        if (!nombre || !telefonoCelular || !calle || !numeroExterior || !colonia || !municipio || !estado || !pais || !giro || !descripcion) {
            setError(true);
            return;
        }

        setError(false);

        try {
            const response = await fetch(`${API}/CrearEmpresa/`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({
                    nombre,
                    telefono_celular: telefonoCelular,
                    calle,
                    numero_exterior: numeroExterior,
                    numero_interior: numeroInterior,
                    colonia,
                    municipio,
                    estado,
                    pais,
                    giro,
                    descripcion
                })
            });

            const data = await response.json();

            if (data.success) {
                alert("Empresa creada correctamente");
                navigate("/MainPage");
            } else {
                alert(data.error || "Error al crear empresa");
            }

        } catch (error) {
            alert("Error de conexion con el servidor");
        }
    };

    return (
        <div className="login-page">
            <div className="login-container">
                {/* Header */}
                <div className="login-header">
                    <div className="logo">
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="24"
                            height="24"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="text-primary-foreground"
                        >
                            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                            <polyline points="10 17 15 12 10 7" />
                            <line x1="15" y1="12" x2="3" y2="12" />
                        </svg>
                    </div>
                    <h1 className="title">Crear Empresa</h1>
                    <p className="subtitle">Rellena los datos para registrar tu empresa</p>
                </div>

                {/* Card */}
                <div className="card">
                    {error && (
                        <div className="alert">
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="shrink-0 text-destructive"
                            >
                                <circle cx="12" cy="12" r="10" />
                                <line x1="12" y1="8" x2="12" y2="12" />
                                <line x1="12" y1="16" x2="12.01" y2="16" />
                            </svg>
                            <span className="alert-text">Por favor completa todos los campos</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="form">
                        <div className="form-group">
                            <label className="label">Nombre</label>
                            <input
                                type="text"
                                value={nombre}
                                onChange={(e) => setNombre(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Telefono Celular</label>
                            <input
                                type="number"
                                value={telefonoCelular}
                                onChange={(e) => setTelefonoCelular(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Calle</label>
                            <input
                                type="text"
                                value={calle}
                                onChange={(e) => setCalle(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Numero Exterior</label>
                            <input
                                type="number"
                                value={numeroExterior}
                                onChange={(e) => setNumeroExterior(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Numero Interior</label>
                            <input
                                type="number"
                                value={numeroInterior}
                                onChange={(e) => setNumeroInterior(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Colonia</label>
                            <input
                                type="text"
                                value={colonia}
                                onChange={(e) => setColonia(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Municipio</label>
                            <input
                                type="text"
                                value={municipio}
                                onChange={(e) => setMunicipio(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Estado</label>
                            <input
                                type="text"
                                value={estado}
                                onChange={(e) => setEstado(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Pais</label>
                            <input
                                type="text"
                                value={pais}
                                onChange={(e) => setPais(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Giro</label>
                            <input
                                type="text"
                                value={giro}
                                onChange={(e) => setGiro(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="label">Descripcion</label>
                            <input
                                type="text"
                                value={descripcion}
                                onChange={(e) => setDescripcion(e.target.value)}
                                className="input"
                                required
                            />
                        </div>
                        <button type="submit" className="btn">Enviar</button>
                    </form>
                </div>

                {/* Footer */}
                <p className="footer-text">Los datos proporcionados son confidenciales</p>
            </div>
        </div>
    );
}