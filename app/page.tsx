import Calculator from "../components/Calculator";

export default function Page() {
  return (
    <main className="container">
      <h1 className="title">Scientific Calculator</h1>
      <Calculator />
      <footer className="footer">Modeled for precision and speed. DEG/RAD, memory, history, keyboard.</footer>
    </main>
  );
}
