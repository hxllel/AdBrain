import { Link } from "react-router-dom"


export default function MainPage(){

    return(
        <div>
            <h1>Main Page</h1>

            <div>
                <Link to = "/CrearEmpresa">Crear Empresa</Link>
            </div>
        </div>
    )
}