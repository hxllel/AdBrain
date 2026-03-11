import { useState } from "react"
import { useNavigate } from "react-router-dom";
import "./Registrarse.css";

export default function Registrarse(){

    const [correo, setCorreo] = useState("");
    const navigate = useNavigate();
    const [contrasena , setContrasena] = useState("");
    const [repContra, setRepContra] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showRepPassword, setShowRepPassword] = useState(false);
    const [error, setError] = useState(false);
    const [isLoading, setIsLoading] = useState(false);


    const API = "http://localhost:3000";



    const handleSubmit = async(e: React.SubmitEvent<HTMLFormElement>) =>{
        e.preventDefault();

        setError(false);

        if(correo === "" || contrasena ==="" || repContra === "" || contrasena !== repContra){
            setError(true);
            return;
        }

        setIsLoading(true);

        try{
            
            const response = await fetch(`${API}/Registrarse/`,{
                method:"POST",
                headers:{"Content-Type": "application/json"},
                body: JSON.stringify({correo, contrasena})
            });

            const data = await response.json();
            if(data.success){
                alert("Ha creado su cuenta, inicie sesion");
                navigate("/IniciarSesion/");
            }
            else{
                alert("No ha sido posible crear la cuenta debido a " + data.msg);
            }
            
        }catch{
            alert('Ocurrio un error');
        } finally {
            setIsLoading(false);
        }
    }
    return(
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
                    <h1 className="title">Registrarse</h1>
                    <p className="subtitle">Crea tu cuenta para acceder a AdBrain</p>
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
                            <span className="alert-text">Todos los campos son obligatorios y las contraseñas deben coincidir</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="form">
                        {/* Correo */}
                        <div className="form-group">
                            <label htmlFor="correo" className="label">Correo Electrónico</label>
                            <input
                                id="correo"
                                type="email"
                                placeholder="Escribe tu correo"
                                value={correo}
                                onChange={(e) => setCorreo(e.target.value)}
                                className="input"
                            />
                        </div>

                        {/* Contraseña */}
                        <div className="form-group">
                            <label htmlFor="contrasena" className="label">Contraseña</label>
                            <div className="password-wrapper">
                                <input
                                    id="contrasena"
                                    type={showPassword ? "text" : "password"}
                                    placeholder="Ingresa tu contraseña"
                                    value={contrasena}
                                    onChange={(e) => setContrasena(e.target.value)}
                                    className="input"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="password-toggle"
                                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                                >
                                    {showPassword ? (
                                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                                            <line x1="1" y1="1" x2="23" y2="23" />
                                        </svg>
                                    ) : (
                                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                            <circle cx="12" cy="12" r="3" />
                                        </svg>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Repetir Contraseña */}
                        <div className="form-group">
                            <label htmlFor="repContrasena" className="label">Repetir Contraseña</label>
                            <div className="password-wrapper">
                                <input
                                    id="repContrasena"
                                    type={showRepPassword ? "text" : "password"}
                                    placeholder="Repite tu contraseña"
                                    value={repContra}
                                    onChange={(e) => setRepContra(e.target.value)}
                                    className="input"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowRepPassword(!showRepPassword)}
                                    className="password-toggle"
                                    aria-label={showRepPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                                >
                                    {showRepPassword ? (
                                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                                            <line x1="1" y1="1" x2="23" y2="23" />
                                        </svg>
                                    ) : (
                                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                            <circle cx="12" cy="12" r="3" />
                                        </svg>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Submit */}
                        <button type="submit" disabled={isLoading} className="btn">
                            {isLoading ? (
                                <svg className="spinner" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" opacity="0.25" />
                                    <path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                            ) : (
                                "Registrarse"
                            )}
                        </button>
                    </form>
                </div>

                {/* Footer */}
                <p className="footer-text">Al registrarte, aceptas nuestros términos y condiciones</p>
            </div>
        </div>
    )
}