import React, { useState, useEffect, useCallback } from 'react';
import Papa from 'papaparse';

// 1. Move Constants and Helper Functions to the top (prevents hoisting errors)
const STATE_NAMES = ['Sufficient', 'Medium', 'Low', 'Out'];
const LIMITS = { SUFFICIENT: 200, MEDIUM: 50, LOW: 1 };

const getIdx = (lv) => {
  if (lv > LIMITS.SUFFICIENT) return 0;
  if (lv >= LIMITS.MEDIUM) return 1;
  if (lv >= LIMITS.LOW) return 2;
  return 3;
};

const App = () => {
  const [data, setData] = useState([]);
  const [tpm, setTpm] = useState(null);
  const [forecast, setForecast] = useState([]);
  const [loading, setLoading] = useState(true);
  const [daysToPredict, setDaysToPredict] = useState(14); // Now used in UI

  // 2. Pure Death Markov Logic
  const calculateMarkovTPM = (history) => {
    let counts = Array(4).fill(0).map(() => Array(4).fill(0));

    history.forEach(row => {
      const currentInv = row["Inventory Level"];
      const unitsSold = row["Units Sold"];
      
      const startState = getIdx(currentInv);
      const endState = getIdx(Math.max(0, currentInv - unitsSold));
      
      counts[startState][endState]++;
    });

    return counts.map(row => {
      const sum = row.reduce((a, b) => a + b, 0);
      return sum > 0 ? row.map(v => v / sum) : [0, 0, 0, 1];
    });
  };

  // 3. Timeline Generation (v * P^n)
  const generateTimeline = useCallback((matrix, currentInventory, n) => {
    if (!matrix) return;

    let stateVector = [0, 0, 0, 0];
    stateVector[getIdx(currentInventory)] = 1; // Start at 100% current state

    let timeline = [];

    for (let day = 0; day <= n; day++) {
      const maxProbIdx = stateVector.indexOf(Math.max(...stateVector));
      
      timeline.push({
        day,
        state: STATE_NAMES[maxProbIdx],
        prob: Math.max(...stateVector)
      });

      // Evolve: v_next = v_current * P
      let nextVector = [0, 0, 0, 0];
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          nextVector[j] += stateVector[i] * matrix[i][j];
        }
      }
      stateVector = nextVector;
    }
    setForecast(timeline);
  }, []);

  // 4. Data Loading
  useEffect(() => {
    fetch('/S001_processed_data.csv')
      .then(res => res.text())
      .then(csv => {
        Papa.parse(csv, {
          header: true,
          dynamicTyping: true,
          skipEmptyLines: true,
          complete: (results) => {
            const p0001 = results.data.filter(r => r["Product ID"] === 'P0001' && r["Inventory Level"] != null);
            
            if (p0001.length > 0) {
              const matrix = calculateMarkovTPM(p0001);
              const lastInv = p0001[p0001.length - 1]["Inventory Level"];
              
              setData(p0001); // Use data state
              setTpm(matrix);
              generateTimeline(matrix, lastInv, daysToPredict);
            }
            setLoading(false);
          }
        });
      });
  }, [daysToPredict, generateTimeline]); // Re-runs when days slider moves

  if (loading) return <div style={{padding: '20px'}}>Loading P0001 Markov Model...</div>;

  return (
    <div style={{ padding: '30px', fontFamily: 'monospace', maxWidth: '900px', margin: 'auto' }}>
      <h1>Inventory State: P0001 (Birth-Death Model)</h1>

      {/* Control Panel */}
      <div style={{ marginBottom: '20px', padding: '15px', background: '#f0f0f0' }}>
        <label>Forecast Horizon: <strong>{daysToPredict} Days</strong></label><br/>
        <input 
          type="range" min="1" max="30" 
          value={daysToPredict} 
          onChange={(e) => setDaysToPredict(parseInt(e.target.value))} 
          style={{ width: '100%' }}
        />
        <p>Current Inventory: <strong>{data[data.length - 1]?.["Inventory Level"]} units</strong></p>
      </div>

      {/* 1. TPM Display */}
      <section style={{ marginBottom: '40px' }}>
        <h3>1. Pure Death Transition Matrix</h3>
        <table border="1" cellPadding="10" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
          <thead>
            <tr style={{ backgroundColor: '#eee' }}>
              <th>From \ To</th>
              {STATE_NAMES.map(s => <th key={s}>{s}</th>)}
            </tr>
          </thead>
          <tbody>
            {tpm && tpm.map((row, i) => (
              <tr key={i}>
                <td style={{ fontWeight: 'bold' }}>{STATE_NAMES[i]}</td>
                {row.map((prob, j) => (
                  <td key={j}>{prob.toFixed(4)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 2. Timeline Display */}
      <section>
        <h3>2. Predicted State Timeline (Highest Probability)</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
          {forecast.map((f) => (
            <div key={f.day} style={{ 
              display: 'flex', 
              justifyContent: 'space-between',
              padding: '8px',
              borderLeft: `10px solid ${f.state === 'Out' ? 'red' : f.state === 'Low' ? 'orange' : 'green'}`,
              background: '#f9f9f9'
            }}>
              <span><strong>Day {f.day}</strong></span>
              <span>State: <strong>{f.state}</strong></span>
              <span>Confidence: {(f.prob * 100).toFixed(1)}%</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default App;