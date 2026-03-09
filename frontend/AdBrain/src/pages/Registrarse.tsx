import { useState } from "react"
import { useNavigate } from "react-router-dom";

export default function Registrarse(){

    const [correo, setCorreo] = useState("");
    const navigate = useNavigate();
    const [contrasena , setContrasena] = useState("");
    const [repContra, setRepContra] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState(false);


    const API = "http://localhost:3000";



    const handleSubmit = async(e: React.SubmitEvent<HTMLFormElement>) =>{
        e.preventDefault();

        setError(false);

        if(correo === "" || contrasena ==="" || repContra === "" || contrasena !== repContra){
            setError(true);
            return;
        }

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
        }
    }
    return(
        <div>


            <h1>Registrarse</h1>

            <form onSubmit={handleSubmit}>

                <div>
                    <label>Correo Electronico</label>
                    <input id = "id"
                    type ="email"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    />
                    

                </div>

                <div>
                    <label>Ingresa una contrasaeña</label>
                    <input 
                        id = "contraseña"
                        type = {showPassword ? "text" : "password"}
                        placeholder="Ingresa tu contraseña"
                        value = {contrasena}
                        onChange={(e) => setContrasena(e.target.value)}

                        
                    />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="password-toggle"
                  aria-label={showPassword ? "Ocultar contrasena" : "Mostrar contrasena"}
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

                <div>
                    <label>Ingresa nuevamente tu contrasaeña</label>
                    <input 
                        id = "contraseña2"
                        type = {showPassword ? "text" : "password"}
                        placeholder="Ingresa tu contraseña"
                        value = {repContra}
                        onChange={(e) => setRepContra(e.target.value)}

                        
                    />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="password-toggle"
                  aria-label={showPassword ? "Ocultar contrasena" : "Mostrar contrasena"}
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

                <button type ="submit">Registrarse</button>
            </form>

        </div>
    )
}