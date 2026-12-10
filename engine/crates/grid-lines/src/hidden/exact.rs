//! Whole-number arithmetic that never rounds.
//!
//! Every point the hidden-line pass tests is a whole number of micrometres, and the direction it
//! looks along is a vector of whole numbers. So every test it makes (which side of a plane a point
//! lies, which side of a line on paper, where along an edge another edge crosses it) is the sign
//! of a determinant of whole numbers, worked out exactly in 128 bits. A place along an edge is a
//! fraction of two such determinants, and two places are compared by multiplying across, which
//! needs about 230 bits: [`Wide`] holds those products.
//!
//! The budget: points lie within [`REACH`] of the drawing's own middle, so a difference of two
//! points is under 2^37, and a direction's parts are under 2^25. A determinant of three
//! differences is then under 2^114, one of two differences and a direction under 2^102.

use std::cmp::Ordering;

/// A point or a vector in the building, in whole micrometres.
pub(super) type V = [i64; 3];

/// How far from the drawing's middle a point may lie, in micrometres (2^36, about 68 km), so that
/// every determinant below fits in 128 bits.
pub(super) const REACH: i64 = 1 << 36;

pub(super) fn minus(a: V, b: V) -> V {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

/// a × b, exact.
pub(super) fn cross(a: V, b: V) -> [i128; 3] {
    let (a, b) = (a.map(i128::from), b.map(i128::from));
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

/// n · v, exact while the parts of n stay under 2^89.
pub(super) fn dot(n: [i128; 3], v: V) -> i128 {
    n[0] * i128::from(v[0]) + n[1] * i128::from(v[1]) + n[2] * i128::from(v[2])
}

/// n × v, exact while the parts of n stay under 2^89.
pub(super) fn cross_wide(n: [i128; 3], v: V) -> [i128; 3] {
    let v = v.map(i128::from);
    [
        n[1] * v[2] - n[2] * v[1],
        n[2] * v[0] - n[0] * v[2],
        n[0] * v[1] - n[1] * v[0],
    ]
}

/// The sign of a · b, exact for any two vectors of 128-bit parts.
pub(super) fn dot_sign(a: [i128; 3], b: [i128; 3]) -> i32 {
    (0..3)
        .fold(Wide::ZERO, |sum, k| sum.plus(Wide::product(a[k], b[k])))
        .signum()
}

fn gcd(mut a: u128, mut b: u128) -> u128 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

/// The vector in lowest terms, turned so its first part that is not zero is positive; and whether
/// it was turned.
pub(super) fn lowest(v: [i128; 3]) -> ([i128; 3], bool) {
    let g = v.iter().fold(0, |g, x| gcd(g, x.unsigned_abs())).max(1) as i128;
    let v = v.map(|x| x / g);
    let turned = v.iter().find(|&&x| x != 0).is_some_and(|&x| x < 0);
    (if turned { v.map(|x| -x) } else { v }, turned)
}

// ---- Wide: products of two 128-bit numbers -------------------------------------------------------

/// A whole number of up to 256 bits, as a sign and four 64-bit limbs, the least first. It holds
/// the product of two 128-bit numbers and sums of a few such products, which is all the pass needs.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Wide {
    negative: bool,
    limbs: [u64; 4],
}

fn add_limbs(a: [u64; 4], b: [u64; 4]) -> [u64; 4] {
    let mut out = [0; 4];
    let mut carry = 0u128;
    for i in 0..4 {
        let s = u128::from(a[i]) + u128::from(b[i]) + carry;
        out[i] = s as u64;
        carry = s >> 64;
    }
    debug_assert_eq!(carry, 0, "a sum past 256 bits");
    out
}

/// a − b, for a ≥ b.
fn sub_limbs(a: [u64; 4], b: [u64; 4]) -> [u64; 4] {
    let mut out = [0; 4];
    let mut borrow = 0i128;
    for i in 0..4 {
        let mut d = i128::from(a[i]) - i128::from(b[i]) - borrow;
        borrow = 0;
        if d < 0 {
            d += 1 << 64;
            borrow = 1;
        }
        out[i] = d as u64;
    }
    out
}

fn cmp_limbs(a: &[u64; 4], b: &[u64; 4]) -> Ordering {
    for i in (0..4).rev() {
        match a[i].cmp(&b[i]) {
            Ordering::Equal => continue,
            other => return other,
        }
    }
    Ordering::Equal
}

/// The limbs times a 128-bit magnitude; the product must stay under 2^256.
fn mul_limbs(a: [u64; 4], b: u128) -> [u64; 4] {
    let b = [b as u64, (b >> 64) as u64];
    let mut out = [0u64; 6];
    for (j, &bj) in b.iter().enumerate() {
        let mut carry = 0u128;
        for i in 0..4 {
            let t = u128::from(a[i]) * u128::from(bj) + u128::from(out[i + j]) + carry;
            out[i + j] = t as u64;
            carry = t >> 64;
        }
        out[j + 4] = carry as u64;
    }
    debug_assert!(out[4] == 0 && out[5] == 0, "a product past 256 bits");
    [out[0], out[1], out[2], out[3]]
}

impl Wide {
    pub(super) const ZERO: Wide = Wide {
        negative: false,
        limbs: [0; 4],
    };

    pub(super) fn of(v: i128) -> Wide {
        let m = v.unsigned_abs();
        Wide {
            negative: v < 0,
            limbs: [m as u64, (m >> 64) as u64, 0, 0],
        }
    }

    fn is_zero(&self) -> bool {
        self.limbs == [0; 4]
    }

    fn normal(self) -> Wide {
        if self.is_zero() { Wide::ZERO } else { self }
    }

    /// a × b, exact.
    pub(super) fn product(a: i128, b: i128) -> Wide {
        Wide::of(a).times(b)
    }

    /// self × k, exact while the result stays under 2^255.
    pub(super) fn times(self, k: i128) -> Wide {
        Wide {
            negative: self.negative != (k < 0),
            limbs: mul_limbs(self.limbs, k.unsigned_abs()),
        }
        .normal()
    }

    pub(super) fn plus(self, other: Wide) -> Wide {
        if self.negative == other.negative {
            return Wide {
                negative: self.negative,
                limbs: add_limbs(self.limbs, other.limbs),
            }
            .normal();
        }
        match cmp_limbs(&self.limbs, &other.limbs) {
            Ordering::Equal => Wide::ZERO,
            Ordering::Greater => Wide {
                negative: self.negative,
                limbs: sub_limbs(self.limbs, other.limbs),
            },
            Ordering::Less => Wide {
                negative: other.negative,
                limbs: sub_limbs(other.limbs, self.limbs),
            },
        }
    }

    pub(super) fn minus(self, other: Wide) -> Wide {
        self.plus(other.negated())
    }

    pub(super) fn negated(self) -> Wide {
        Wide {
            negative: !self.negative,
            limbs: self.limbs,
        }
        .normal()
    }

    /// −1, 0 or 1.
    pub(super) fn signum(&self) -> i32 {
        if self.is_zero() {
            0
        } else if self.negative {
            -1
        } else {
            1
        }
    }

    pub(super) fn compare(&self, other: &Wide) -> Ordering {
        match (self.signum(), other.signum()) {
            (a, b) if a != b => a.cmp(&b),
            (0, _) => Ordering::Equal,
            (1, _) => cmp_limbs(&self.limbs, &other.limbs),
            _ => cmp_limbs(&other.limbs, &self.limbs),
        }
    }

    /// Near enough, as a double: only ever a first guess that exact sums then put right.
    fn approx(&self) -> f64 {
        let mut v = 0.0;
        for &limb in self.limbs.iter().rev() {
            v = v * 18_446_744_073_709_551_616.0 + limb as f64;
        }
        if self.negative { -v } else { v }
    }

    /// The nearest whole number to self / d, for d > 0, a half going to the one that makes
    /// `base` plus it even: the quotient must fit 64 bits. Guessed in doubles, then put right
    /// exactly, so the answer never depends on rounding.
    pub(super) fn round_div(self, d: i128, base: i128) -> i128 {
        debug_assert!(d > 0);
        let mut q = libm::round(self.approx() / d as f64) as i128;
        let mut r = self.minus(Wide::product(q, d));
        let twice = |r: &Wide| r.plus(*r);
        let (dd, minus_dd) = (Wide::of(d), Wide::of(-d));
        while twice(&r).compare(&dd) == Ordering::Greater {
            q += 1;
            r = r.minus(dd);
        }
        while twice(&r).compare(&minus_dd) == Ordering::Less {
            q -= 1;
            r = r.plus(dd);
        }
        if twice(&r).compare(&dd) == Ordering::Equal && (base + q) % 2 != 0 {
            q += 1;
        } else if twice(&r).compare(&minus_dd) == Ordering::Equal && (base + q) % 2 != 0 {
            q -= 1;
        }
        q
    }
}

/// Where a plane meets the edge a→b, whose ends lie at signed distances `da` and `db` from it
/// (of opposite signs): each coordinate rounded to the whole micrometre, halves to even, as a
/// point of the building (`middle` added), so it rounds the same however the building is moved
/// or mirrored. The distances may be any size a plane test gives.
pub(super) fn meet(a: V, b: V, da: i128, db: i128, middle: V) -> V {
    let w = da - db;
    let (w, da) = if w < 0 { (-w, -da) } else { (w, da) };
    [0, 1, 2].map(|k| {
        let at = i128::from(a[k]) + i128::from(middle[k]);
        let offset = Wide::product(i128::from(b[k] - a[k]), da).round_div(w, at);
        (at + offset - i128::from(middle[k])) as i64
    })
}

/// The numbers the inside test works in: 128 bits where the sizes allow it, [`Wide`] where not.
pub(super) trait Exact: Copy {
    fn of(v: i128) -> Self;
    fn plus(self, other: Self) -> Self;
    fn minus(self, other: Self) -> Self;
    fn times(self, k: i128) -> Self;
    fn compare(&self, other: &Self) -> Ordering;
    fn signum(&self) -> i32;
}

impl Exact for i128 {
    fn of(v: i128) -> i128 {
        v
    }
    fn plus(self, other: i128) -> i128 {
        self + other
    }
    fn minus(self, other: i128) -> i128 {
        self - other
    }
    fn times(self, k: i128) -> i128 {
        self * k
    }
    fn compare(&self, other: &i128) -> Ordering {
        self.cmp(other)
    }
    fn signum(&self) -> i32 {
        i128::signum(*self) as i32
    }
}

impl Exact for Wide {
    fn of(v: i128) -> Wide {
        Wide::of(v)
    }
    fn plus(self, other: Wide) -> Wide {
        Wide::plus(self, other)
    }
    fn minus(self, other: Wide) -> Wide {
        Wide::minus(self, other)
    }
    fn times(self, k: i128) -> Wide {
        Wide::times(self, k)
    }
    fn compare(&self, other: &Wide) -> Ordering {
        Wide::compare(self, other)
    }
    fn signum(&self) -> i32 {
        Wide::signum(self)
    }
}

// ---- Ratio: a place along an edge ----------------------------------------------------------------

/// A fraction n / d with d > 0: where along an edge, from 0 at its start to 1 at its end, a
/// crossing or a plane falls. Compared exactly, never rounded.
#[derive(Clone, Copy, Debug)]
pub(super) struct Ratio {
    pub(super) n: i128,
    pub(super) d: i128,
}

impl Ratio {
    pub(super) const ZERO: Ratio = Ratio { n: 0, d: 1 };
    pub(super) const ONE: Ratio = Ratio { n: 1, d: 1 };

    /// n / d, for d not zero.
    pub(super) fn new(n: i128, d: i128) -> Ratio {
        debug_assert!(d != 0);
        if d < 0 {
            Ratio { n: -n, d: -d }
        } else {
            Ratio { n, d }
        }
    }

    pub(super) fn compare(&self, other: &Ratio) -> Ordering {
        if self.d == other.d {
            return self.n.cmp(&other.n);
        }
        Wide::product(self.n, other.d).compare(&Wide::product(other.n, self.d))
    }

    pub(super) fn less(&self, other: &Ratio) -> bool {
        self.compare(other) == Ordering::Less
    }

    pub(super) fn equal(&self, other: &Ratio) -> bool {
        self.compare(other) == Ordering::Equal
    }

    /// A fraction strictly between two different ones: (n1 + n2) / (d1 + d2).
    pub(super) fn mediant(&self, other: &Ratio) -> Ratio {
        Ratio {
            n: self.n + other.n,
            d: self.d + other.d,
        }
    }

    pub(super) fn approx(&self) -> f64 {
        self.n as f64 / self.d as f64
    }
}

/// The places sorted, each once.
pub(super) fn sort_places(places: &mut Vec<Ratio>) {
    places.sort_by(|a, b| a.compare(b));
    places.dedup_by(|a, b| a.equal(b));
}

/// The nearest whole number to n / d, a half going to the even one: what [`Wide::round_div`]
/// gives, worked out the plain way, to check it by.
#[cfg(test)]
fn round_ratio(n: i128, d: i128) -> i128 {
    let (n, d) = if d < 0 { (-n, -d) } else { (n, d) };
    let mut q = n / d;
    if n % d != 0 && n < 0 {
        q -= 1;
    }
    let r = n - q * d;
    match (2 * r).cmp(&d) {
        Ordering::Less => q,
        Ordering::Greater => q + 1,
        Ordering::Equal if q % 2 == 0 => q,
        Ordering::Equal => q + 1,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wide_products_compare_exactly() {
        let big = (1i128 << 115) + 12_345;
        let a = Wide::product(big, big - 1);
        let b = Wide::product(big - 1, big);
        assert_eq!(a.compare(&b), Ordering::Equal);
        let c = Wide::product(big, big).minus(Wide::of(1));
        assert_eq!(a.compare(&c), Ordering::Less);
        assert_eq!(
            Wide::product(-big, big).compare(&Wide::product(big, -big)),
            Ordering::Equal
        );
        assert_eq!(Wide::product(-3, 5).plus(Wide::of(15)).signum(), 0);
    }

    #[test]
    fn places_along_an_edge_compare_exactly() {
        let third = Ratio::new(1, 3);
        let near = Ratio::new((1i128 << 100) + 1, 3i128 << 100);
        assert!(third.less(&near));
        assert!(Ratio::new(-2, -6).equal(&third));
        let m = third.mediant(&near);
        assert!(third.less(&m) && m.less(&near));
    }

    #[test]
    fn halves_round_to_even_either_way_round() {
        assert_eq!(round_ratio(5, 2), 2);
        assert_eq!(round_ratio(-5, 2), -2);
        assert_eq!(round_ratio(7, 2), 4);
        assert_eq!(round_ratio(-7, 2), -4);
        assert_eq!(round_ratio(10, 3), 3);
        assert_eq!(round_ratio(-10, 3), -3);
        assert_eq!(round_ratio(11, -3), -4);
    }

    #[test]
    fn wide_quotients_round_like_small_ones() {
        for (n, d, base) in [
            (5, 2, 0),
            (5, 2, 1),
            (-5, 2, 0),
            (-7, 2, 1),
            (10, 3, 0),
            (-10, 3, 7),
        ] {
            let q = Wide::of(n).round_div(d, base);
            assert_eq!(
                base + q,
                round_ratio(base * d + n, d),
                "{n} / {d} from {base}"
            );
        }
        // A quotient whose numbers pass 128 bits: (2^120 + 2^119) / 2^120 is 1.5, to even 2.
        let big = Wide::product(3, 1 << 118).times(2);
        assert_eq!(big.round_div(1 << 120, 0), 2);
        assert_eq!(big.round_div(1 << 120, 1), 1);
    }

    #[test]
    fn a_plane_meets_an_edge_at_the_same_point_mirrored_and_moved() {
        let (a, b) = ([0, 0, 0], [10, 7, 3]);
        let p = meet(a, b, 1, -2, [0; 3]);
        let mirrored = meet([0, 0, 0], [-10, -7, -3], 1, -2, [0; 3]);
        assert_eq!(p, mirrored.map(|v| -v));
        let moved = meet(a, b, 1, -2, [1_000_001, 0, 0]);
        assert_eq!(moved, p);
    }
}
