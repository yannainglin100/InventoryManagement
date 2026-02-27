import React, { useState, useEffect, useMemo } from 'react';
import Papa from 'papaparse';

// --- Constants & Styling ---
const STATE_NAMES = ['Sufficient', 'Medium', 'Low', 'Out'];
const LIMITS = { SUFFICIENT: 200, MEDIUM: 50, LOW: 1 };
const COLORS = {
  Sufficient: '#27ae60', 
  Medium: '#f1c40f', 
  Low: '#ff85a2', 
  Out: '#e74c3c',
  Border: '#2c3e50', 
  PanelBg: '#ffffff',
  PageBg: '#f5f6fa',
  Primary: '#2f3640'
};

const getIdx = (lv) => {
  if (lv > LIMITS.SUFFICIENT) return 0;
  if (lv >= LIMITS.MEDIUM) return 1;
  if (lv >= LIMITS.LOW) return 2;
  return 3;
};

const App = () => {
  const [allData, setAllData] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('P0001');
  const [days, setDays] = useState(10);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/S001_processed_data.csv')
      .then(res => res.text())
      .then(csv => {
        Papa.parse(csv, {
          header: true,
          dynamicTyping: true,
          skipEmptyLines: true,
          complete: (results) => {
            setAllData(results.data);
            setLoading(false);
          }
        });
      });
  }, []);

  const productIds = useMemo(() => 
    [...new Set(allData.map(item => item["Product ID"]))].filter(Boolean).sort()
  , [allData]);

  const productInfo = useMemo(() => {
    const history = allData.filter(r => r["Product ID"] === selectedProduct);
    if (history.length === 0) return { matrix: null, currentInv: 0 };

    let counts = Array(4).fill(0).map(() => Array(4).fill(0));
    history.forEach(row => {
      const s1 = getIdx(row["Inventory Level"]);
      const s2 = getIdx(Math.max(0, row["Inventory Level"] - (row["Units Sold"] || 0)));
      counts[s1][s2]++;
    });

    const matrix = counts.map(row => {
      const sum = row.reduce((a, b) => a + b, 0);
      return sum > 0 ? row.map(v => v / sum) : [0, 0, 0, 1];
    });

    return {
      matrix,
      currentInv: history[history.length - 1]["Inventory Level"]
    };
  }, [allData, selectedProduct]);

  const forecast = useMemo(() => {
    const { matrix, currentInv } = productInfo;
    if (!matrix) return [];

    let v = [0, 0, 0, 0];
    v[getIdx(currentInv)] = 1;
    let timeline = [];

    for (let d = 0; d <= days; d++) {
      const maxIdx = v.indexOf(Math.max(...v));
      timeline.push({
        day: d,
        state: STATE_NAMES[maxIdx],
        prob: Math.max(...v)
      });

      let vNext = [0, 0, 0, 0];
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          vNext[j] += v[i] * matrix[i][j];
        }
      }
      v = vNext;
    }
    return timeline;
  }, [productInfo, days]);

  if (loading) {
    return (
      <div style={{ padding: '50px', textAlign: 'center' }}>
        Initializing System...
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: COLORS.PageBg,
        minHeight: '100vh',
        width: '100vw', // Forced to viewport width
        margin: 0,
        padding: '30px',
        fontFamily: 'sans-serif',
        boxSizing: 'border-box'
      }}
    >
      <div style={{ width: '100%', margin: 0 }}>
        <header
          style={{
            marginBottom: '25px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            width: '100%'
          }}
        >
          <div>
            <h1 style={{ color: COLORS.Primary, margin: 0, fontSize: '32px' }}>
              Inventory Matrix Intelligence
            </h1>
            <p style={{ margin: '5px 0', color: '#636e72', fontWeight: 'bold' }}>
              Markov Chain Process Forecasting
            </p>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '10px' }}>
              PRODUCT SELECTOR
            </span>
            <select
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
              style={{
                padding: '10px 15px',
                borderRadius: '4px',
                border: `2px solid ${COLORS.Primary}`,
                fontSize: '16px',
                fontWeight: 'bold'
              }}
            >
              {productIds.map(id => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
          </div>
        </header>

        {/* Grid uses 1fr to fill the remaining screen space to the right */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '750px 1fr',
            gap: '30px',
            alignItems: 'start',
            width: '100%'
          }}
        >
          {/* LEFT COLUMN: Controls & Matrix */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>
            {/* Control Panel */}
            <div
              style={{
                backgroundColor: COLORS.PanelBg,
                padding: '25px',
                borderRadius: '8px',
                border: '1px solid #ddd',
                boxShadow: '0 4px 6px rgba(0,0,0,0.05)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
                <label style={{ fontSize: '18px' }}>
                  Forecast Range: <strong>{days} Days</strong>
                </label>
                <span style={{ fontSize: '18px' }}>
                  Current Stock: <strong>{productInfo.currentInv} Units</strong>
                </span>
              </div>

              <input
                type="range"
                min="1"
                max="30"
                value={days}
                onChange={(e) => setDays(parseInt(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>

            {/* TPM Table - All numbers Bold & Black */}
            <div
              style={{
                backgroundColor: COLORS.PanelBg,
                padding: '30px',
                borderRadius: '8px',
                border: '1px solid #ddd',
                boxShadow: '0 4px 6px rgba(0,0,0,0.05)'
              }}
            >
              <h3 style={{ marginTop: 0, marginBottom: '25px', fontSize: '20px' }}>
                Transition Probability Matrix
              </h3>

              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  border: `3px solid ${COLORS.Primary}`
                }}
              >
                <thead>
                  <tr style={{ backgroundColor: '#f1f2f6' }}>
                    <th style={{ border: `1px solid ${COLORS.Primary}`, padding: '15px', textAlign: 'left' }}>STATE</th>
                    {STATE_NAMES.map(s => (
                      <th key={s} style={{ border: `1px solid ${COLORS.Primary}`, padding: '15px', color: COLORS[s] }}>
                        {s.toUpperCase()}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {productInfo.matrix?.map((row, i) => (
                    <tr key={i}>
                      <td style={{ border: `1px solid ${COLORS.Primary}`, padding: '15px', fontWeight: 'bold', backgroundColor: '#fcfcfc' }}>
                        {STATE_NAMES[i]}
                      </td>
                      {row.map((val, j) => (
                        <td
                          key={j}
                          style={{
                            border: `1px solid ${COLORS.Primary}`,
                            padding: '15px',
                            textAlign: 'center',
                            fontWeight: 'bold', // Numbers bold
                            color: '#000',      // No dimming for 0.0000
                            fontSize: '16px'
                          }}
                        >
                          {val.toFixed(4)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT COLUMN: Timeline stretches to browser edge */}
          <div
            style={{
              backgroundColor: COLORS.PanelBg,
              padding: '30px',
              borderRadius: '8px',
              border: '1px solid #ddd',
              boxShadow: '0 4px 6px rgba(0,0,0,0.05)'
            }}
          >
            <h3 style={{ marginTop: 0, marginBottom: '25px', fontSize: '20px' }}>
              Predicted State Timeline
            </h3>

            <div style={{ borderLeft: '4px solid #eee', marginLeft: '10px', paddingLeft: '30px' }}>
              {forecast.map((f, i) => (
                <div key={i} style={{ marginBottom: '20px', position: 'relative' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: '-38px',
                      top: '6px',
                      width: '14px',
                      height: '14px',
                      borderRadius: '50%',
                      backgroundColor: COLORS[f.state],
                      border: `2px solid ${COLORS.Primary}`
                    }}
                  />
                  <div style={{ fontSize: '13px', color: '#7f8c8d', fontWeight: 'bold' }}>
                    DAY {f.day}
                  </div>
                  <div
                    style={{
                      padding: '12px 20px',
                      borderRadius: '6px',
                      marginTop: '6px',
                      backgroundColor: COLORS[f.state] + '20',
                      border: `1px solid ${COLORS[f.state]}`,
                      display: 'flex',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span style={{ color: COLORS[f.state], fontWeight: 'bold', fontSize: '16px' }}>
                      {f.state.toUpperCase()}
                    </span>
                    <span style={{ fontWeight: 'bold', opacity: 0.8 }}>
                      {(f.prob * 100).toFixed(1)}% Confidence
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;