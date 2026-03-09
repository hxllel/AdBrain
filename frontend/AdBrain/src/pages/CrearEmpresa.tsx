import { useState } from "react";
import { useNavigate } from "react-router-dom";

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
        const navigate = useNavigate();


const API = "http://localhost:3000";
    const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();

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
        <div>
            <h1>Crea una empresa</h1>

            <form onSubmit={handleSubmit}>

                <label>Nombre:</label>
                <input 
                    type="text"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    required 
                />

                <label>Telefono Celular:</label>
                <input 
                    type="number"
                    value={telefonoCelular}
                    onChange={(e) => setTelefonoCelular(e.target.value)}
                    required 
                />

                <label>Calle:</label>
                <input 
                    type="text"
                    value={calle}
                    onChange={(e) => setCalle(e.target.value)}
                    required 
                />

                <label>Numero Exterior:</label>
                <input 
                    type="number"
                    value={numeroExterior}
                    onChange={(e) => setNumeroExterior(e.target.value)}
                    required 
                />

                <label>Numero Interior:</label>
                <input 
                    type="number"
                    value={numeroInterior}
                    onChange={(e) => setNumeroInterior(e.target.value)}
                    required 
                />

                <label>Colonia:</label>
                <input 
                    type="text"
                    value={colonia}
                    onChange={(e) => setColonia(e.target.value)}
                    required 
                />

                <label>Municipio:</label>
                <input 
                    type="text"
                    value={municipio}
                    onChange={(e) => setMunicipio(e.target.value)}
                    required 
                />

                <label>Estado:</label>
                <input 
                    type="text"
                    value={estado}
                    onChange={(e) => setEstado(e.target.value)}
                    required 
                />

                <label>Pais:</label>
                <input 
                    type="text"
                    value={pais}
                    onChange={(e) => setPais(e.target.value)}
                    required 
                />

                <label>Giro:</label>
                <input 
                    type="text"
                    value={giro}
                    onChange={(e) => setGiro(e.target.value)}
                    required 
                />

                <label>Descripcion:</label>
                <input 
                    type="text"
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    required 
                />

                <button type="submit">Enviar</button>

            </form>
        </div>
    );
}