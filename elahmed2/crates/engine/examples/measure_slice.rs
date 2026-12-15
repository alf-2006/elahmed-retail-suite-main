//! Local engine latency, including each on-disk SQLite transaction; not a legacy comparison.
use elahmed_engine::{Command, Engine};
use serde_json::{json, Value};
use std::time::Instant;

fn imei(n: usize) -> String {
    let prefix = format!("35{n:012}");
    let sum: u32 = prefix
        .bytes()
        .enumerate()
        .map(|(i, b)| {
            let k = u32::from(b - b'0') * if i % 2 == 1 { 2 } else { 1 };
            k / 10 + k % 10
        })
        .sum();
    format!("{prefix}{}", (10 - sum % 10) % 10)
}
fn apply(e: &mut Engine, req: Value) -> u128 {
    let c: Command = serde_json::from_value(req).expect("valid fixture");
    let start = Instant::now();
    e.execute(c).expect("benchmark transaction");
    start.elapsed().as_micros()
}
fn stats(mut v: Vec<u128>) -> Value {
    v.sort_unstable();
    let q = |pct: usize| v[(v.len() * pct).div_ceil(100) - 1];
    json!({"n":v.len(),"median_us":q(50),"p95_us":q(95),"max_us":v[v.len()-1]})
}
fn main() {
    let temp = std::env::temp_dir().join(format!(
        "elahmed2-perf-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir(&temp).expect("fresh disposable directory");
    let mut engine =
        Engine::open(&temp.join("experiment.sqlite")).expect("fresh experimental database");
    let mut cash = vec![];
    let mut credit = vec![];
    let mut collect = vec![];
    let runs: usize = std::env::args()
        .nth(1)
        .map_or(100, |s| s.parse().expect("sample size"));
    assert!((100..=2000).contains(&runs), "use 100..=2000 iterations");
    for i in 0..=runs {
        let a = imei(2 * i);
        let b = imei(2 * i + 1);
        apply(
            &mut engine,
            json!({"kind":"purchase","op_id":format!("purchase-{i}"),"supplier":"vendor","sku":"model","imeis":[a,b],"unit_cost":60000}),
        );
        let c = apply(
            &mut engine,
            json!({"kind":"sale","op_id":format!("cash-{i}"),"imei":a,"customer":null,"price":90000,"paid_now":90000}),
        );
        let d = apply(
            &mut engine,
            json!({"kind":"sale","op_id":format!("credit-{i}"),"imei":b,"customer":"buyer","price":90000,"paid_now":0}),
        );
        let p = apply(
            &mut engine,
            json!({"kind":"collect","op_id":format!("collect-{i}"),"sale_id":format!("credit-{i}"),"amount":90000}),
        );
        if i > 0 {
            cash.push(c);
            credit.push(d);
            collect.push(p);
        }
    }
    let end = engine.snapshot().expect("read balances");
    assert_eq!(
        (end.cash, end.receivable, end.available, end.sold),
        ((runs as i64 + 1) * 180000, 0, 0, (runs as i64 + 1) * 2)
    );
    println!(
        "{}",
        json!({"mode":"single connection, file-backed; one warm-up per operation; exact same sample counts","cash_first_50": stats(cash[..50].to_vec()), "cash_last_50": stats(cash[runs-50..].to_vec()), "sales_at_end": end.sales, "cash_sale":stats(cash),"credit_sale":stats(credit),"debt_collection":stats(collect)})
    );
    // Preserve the disposable test directory for optional local inspection.
    eprintln!("disposable fixture: {}", temp.display());
}
