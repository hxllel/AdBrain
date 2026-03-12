
import { Link } from "react-router-dom"
import "./Home.css"
import adBrainImage from "../assets/AdBrain1.jpg"

export default function Home(){

    return(
        <div className="home-container">
            <main className="main">
                <h1>AdBrain</h1>
                <div className="buttons">
                    <Link className="btn" to="/IniciarSesion">Iniciar Sesion</Link>
                    <Link className="btn" to="/Registrarse">Registrarse</Link>
                </div>
                <img src={adBrainImage} alt="AdBrain" className="hero-image" />
                <p className="typewriter">Publica, conecta y vende en un solo lugar.</p>
            </main>
        </div>
    )
}