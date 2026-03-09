
import { Link } from "react-router-dom"

export default function Home(){

    return(
        <div>

            <h1>Home</h1>

            <div>
                <Link to= "/Registrarse">Registrarse</Link>
            </div>
            <div>
                <Link to="/IniciarSesion">Iniciar Sesion</Link>
            </div>
        </div>
    )
}