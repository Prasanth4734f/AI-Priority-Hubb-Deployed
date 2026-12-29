"""
CityBrain Own Semantic Complaint Understanding & Scoring Engine.
Uses TF-IDF (word + character n-grams) and cosine similarity against
multi-dimensional municipal risk prototypes — no external AI APIs.
"""

from typing import Dict, List, Tuple
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np

# Rich semantic prototypes per risk dimension (full scenario descriptions, not single keywords)
DIMENSION_PROTOTYPES: Dict[str, List[Tuple[str, float]]] = {
    "safety": [
        ("exposed electrical wires sparking near pedestrians or school children risk of electrocution", 95.0),
        ("building wall or bridge structure cracking crumbling about to collapse onto people", 95.0),
        ("fire smoke flames or gas cylinder leak spreading in residential or commercial area", 98.0),
        ("deep open manhole or caved in sinkhole on road where vehicles or pedestrians can fall", 90.0),
        ("person injured bleeding unconscious road accident collision needing immediate medical help", 92.0),
        ("violent assault threat weapon harassment or dangerous criminal activity in public", 85.0),
        ("pitch dark street with broken lights making pedestrians unsafe at night", 55.0),
    ],
    "utility": [
        ("major water pipeline burst gushing water flooding street and cutting supply to homes", 85.0),
        ("complete power blackout transformer failure leaving neighborhood without electricity", 80.0),
        ("contaminated muddy foul smelling drinking water coming from taps", 82.0),
        ("main road completely blocked or flooded making traffic impassable", 75.0),
        ("road pothole or damaged pavement slowing vehicles and damaging tires", 45.0),
        ("manhole stuck blocked or overflowing below residential colony", 70.0),
    ],
    "scale": [
        ("entire neighborhood ward sector or hundreds of families affected by outage", 90.0),
        ("busy main road highway junction market or bus stand affecting thousands of commuters", 78.0),
        ("multiple houses or apartment building residents experiencing the same problem", 55.0),
    ],
    "vulnerability": [
        ("right outside school college kindergarten playground where young children walk daily", 92.0),
        ("near hospital clinic ambulance route affecting elderly patients or disabled citizens", 90.0),
        ("close to public drinking water tank food market or crowded community center", 65.0),
    ],
    "urgency": [
        ("happening right now actively spreading getting worse rapidly every minute", 90.0),
        ("unresolved for several days or weeks despite repeated complaints", 60.0),
    ],
    "health": [
        ("raw sewage overflowing into street creating severe stench and disease risk", 85.0),
        ("rotting garbage pile dead animal carcass attracting mosquitoes and stray animals", 70.0),
        ("uncollected household trash or overflowing dustbin on street corner", 45.0),
    ],
}

DEPARTMENT_PROTOTYPES: Dict[str, str] = {
    "Fire & Rescue Services": "fire flames smoke explosion gas leak cylinder blast building collapse wall falling drowning rescue",
    "Electricity & Power Board": "electricity power outage transformer blackout live wire hanging cable sparks short circuit street light",
    "Water Supply & Sewerage Board": "water supply pipeline burst leak drinking water contaminated sewage drain gutter flooding waterlogging",
    "Public Works Department (PWD)": "road pothole crater asphalt pavement footpath sidewalk bridge flyover manhole sinkhole traffic signal",
    "Public Health & Sanitation Department": "garbage trash waste dump dustbin stench foul smell dead animal carcass sanitation litter mosquito",
    "Police & Law Enforcement": "police theft robbery burglary assault fight violence harassment stolen weapon crime threat",
    "Emergency Healthcare & Ambulance Services": "ambulance hospital patient doctor clinic medical paramedic icu first aid injury",
    "Public Transport & Transit Authority": "bus metro transit train bus stop public transport fare",
}

CATEGORY_FALLBACK = {
    "roads": "Public Works Department (PWD)",
    "water": "Water Supply & Sewerage Board",
    "electricity": "Electricity & Power Board",
    "sanitation": "Public Health & Sanitation Department",
    "ambulance": "Emergency Healthcare & Ambulance Services",
    "police": "Police & Law Enforcement",
}

WEIGHTS = {
    "safety": 0.35,
    "utility": 0.20,
    "scale": 0.15,
    "vulnerability": 0.15,
    "urgency": 0.10,
    "health": 0.05,
}


class SemanticComplaintEngine:
    """Self-contained TF-IDF semantic similarity engine for municipal complaints."""

    def __init__(self) -> None:
        self._dim_corpora: Dict[str, List[str]] = {}
        self._dim_weights: Dict[str, List[float]] = {}
        self._dim_vectorizers: Dict[str, TfidfVectorizer] = {}
        self._dim_matrices: Dict[str, np.ndarray] = {}

        for dim, items in DIMENSION_PROTOTYPES.items():
            texts = [t for t, _ in items]
            weights = [w for _, w in items]
            vec_word = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, analyzer="word")
            vec_char = TfidfVectorizer(ngram_range=(3, 5), sublinear_tf=True, analyzer="char_wb")
            mat_word = vec_word.fit_transform(texts)
            mat_char = vec_char.fit_transform(texts)
            self._dim_corpora[dim] = texts
            self._dim_weights[dim] = weights
            self._dim_vectorizers[dim] = (vec_word, vec_char)
            self._dim_matrices[dim] = (mat_word, mat_char)

        self._dept_names = list(DEPARTMENT_PROTOTYPES.keys())
        self._dept_vec = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)
        self._dept_mat = self._dept_vec.fit_transform(list(DEPARTMENT_PROTOTYPES.values()))

    def analyze(self, complaint: str, category: str = "", location: str = "") -> Dict:
        combined = f"{complaint} {location}".strip()
        if not combined:
            return {
                "score": 0,
                "priority": "LOW",
                "department": "General Administration",
                "explanation": "No complaint text provided.",
                "sla": "3-5 Days",
                "dimensions": {k: 0 for k in WEIGHTS},
            }

        dim_scores: Dict[str, int] = {}
        reasons: List[str] = []

        for dim, (vec_word, vec_char) in self._dim_vectorizers.items():
            mat_word, mat_char = self._dim_matrices[dim]
            sims_w = cosine_similarity(vec_word.transform([combined]), mat_word).flatten()
            sims_c = cosine_similarity(vec_char.transform([combined]), mat_char).flatten()
            sims = 0.6 * sims_w + 0.4 * sims_c
            best_idx = int(np.argmax(sims))
            best_sim = float(sims[best_idx])

            if best_sim >= 0.04:
                normalized = min(1.0, best_sim / 0.28)
                score = int(round(normalized * self._dim_weights[dim][best_idx]))
                if score >= 25:
                    reasons.append(f"{dim} ({score}/100)")
            else:
                score = 0
            dim_scores[dim] = score

        raw_score = sum(dim_scores[d] * WEIGHTS[d] for d in WEIGHTS)
        # Boost slightly if multiple dimensions are simultaneously elevated
        active_dims = sum(1 for v in dim_scores.values() if v >= 35)
        if active_dims >= 3:
            raw_score = min(100.0, raw_score * 1.15)

        final_score = min(100, max(5, int(round(raw_score))))

        if final_score >= 72:
            priority, sla = "CRITICAL", "< 30 Minutes"
        elif final_score >= 48:
            priority, sla = "HIGH", "2-6 Hours"
        elif final_score >= 25:
            priority, sla = "MEDIUM", "24-48 Hours"
        else:
            priority, sla = "LOW", "3-5 Days"

        # Department routing via semantic similarity, with category fallback
        dept_sims = cosine_similarity(
            self._dept_vec.transform([complaint]), self._dept_mat
        ).flatten()
        best_dept_idx = int(np.argmax(dept_sims))
        if float(dept_sims[best_dept_idx]) >= 0.08:
            department = self._dept_names[best_dept_idx]
        else:
            department = CATEGORY_FALLBACK.get(category.lower().strip(), "General Administration")

        explanation = (
            f"Semantic Score {final_score}/100 ({priority}) — drivers: {', '.join(reasons[:4])}."
            if reasons
            else f"Semantic Score {final_score}/100 ({priority}) — standard municipal request."
        )

        return {
            "score": final_score,
            "priority": priority,
            "department": department,
            "explanation": explanation,
            "sla": sla,
            "dimensions": dim_scores,
        }


engine = SemanticComplaintEngine()
