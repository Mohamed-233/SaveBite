"""Portable, offline verification: python verify_astar.py. No third-party packages."""
import heapq
import math
import random
from astar_routing import astar, alternative_routes, build_graph, RoutingError, metres, route_directions, Edge


def dijkstra(graph, start, goal):
    """Independent reference for directed graphs without turn restrictions."""
    distances, queue = {start: 0.0}, [(0.0, start)]
    while queue:
        cost, node = heapq.heappop(queue)
        if cost != distances[node]:
            continue
        if node == goal:
            return cost
        for edge in graph.adjacency.get(node, []):
            candidate = cost+edge.length
            if candidate < distances.get(edge.to, math.inf):
                distances[edge.to] = candidate
                heapq.heappush(queue, (candidate, edge.to))
    return math.inf



def verify_alternative_routes():
    # Three independent legal road corridors from node 1 to node 6.
    coords = {
        1: (30.0000, 31.0000), 2: (30.0000, 31.0010),
        3: (30.0005, 31.0010), 4: (30.0010, 31.0010),
        5: (30.0015, 31.0010), 6: (30.0000, 31.0030),
    }
    elements = [dict(type="node", id=node, lat=lat, lon=lon)
                for node, (lat, lon) in coords.items()]
    ways = [
        (101, [1, 2, 6]),
        (102, [1, 3, 6]),
        (103, [1, 4, 6]),
        (104, [1, 5, 6]),
    ]
    elements.extend(dict(type="way", id=way, nodes=nodes,
                         tags={"highway": "residential", "oneway": "yes"})
                    for way, nodes in ways)
    graph = build_graph({"elements": elements})
    routes = alternative_routes(graph, 1, 6, limit=3)
    assert len(routes) == 3, "Expected three alternative paths"
    distances = [route["distance_m"] for route in routes]
    assert distances == sorted(distances), "Alternative routes are not sorted by distance"
    signatures = [tuple((u, e.to, e.way) for u, e in zip(r["nodes"], r["edges"]))
                  for r in routes]
    assert len(set(signatures)) == 3, "Alternative paths are not unique"
    for route in routes:
        assert route["nodes"][0] == 1 and route["nodes"][-1] == 6
        assert len(route["nodes"]) == len(set(route["nodes"])), "A route contains a loop"
        assert math.isclose(route["distance_m"],
                            sum(edge.length for edge in route["edges"]),
                            rel_tol=0, abs_tol=1e-9), "Route distance is not the sum of road edges"


def verify_route_directions():
    route = {
        "nodes": [1, 2, 3, 4],
        "edges": [Edge(2, 10, 100.0, "First Street"),
                  Edge(3, 11, 120.0, "Second Street"),
                  Edge(4, 11, 80.0, "Second Street")],
        "coordinates": [(30.0, 31.0), (30.0, 31.001),
                        (30.001, 31.001), (30.002, 31.001)],
    }
    steps = route_directions(route, "en")
    assert len(steps) == 2, "Adjacent fragments of one street should be combined"
    assert steps[0]["action"] == "Start on"
    assert steps[1]["action"] == "Turn left onto"
    assert math.isclose(sum(step["distance_m"] for step in steps), 300.0,
                        rel_tol=0, abs_tol=1e-9), "Instruction distances must sum to route distance"
    assert route_directions(route, "ar")[0]["action"] == "ابدأ السير في"


def run():
    rng = random.Random(2026)
    reachable = unreachable = 0
    for _ in range(20):
        elements = [dict(type="node", id=i, lat=30.04+rng.random()*.04,
                         lon=31.33+rng.random()*.04) for i in range(1, 16)]
        key = 1
        for u in range(1, 16):
            for v in range(1, 16):
                if u != v and rng.random() < .10:
                    elements.append(dict(type="way", id=key, nodes=[u, v],
                        tags={"highway": "residential", "oneway": "yes"}))
                    key += 1
        graph = build_graph({"elements": elements})
        for _ in range(20):
            start, goal = rng.choices(sorted(graph.nodes), k=2)
            expected = dijkstra(graph, start, goal)
            try:
                result = astar(graph, start, goal)
            except RoutingError:
                assert expected == math.inf, "A* missed a reachable goal"
                unreachable += 1
                continue
            assert math.isclose(result["distance_m"], expected, abs_tol=1e-6), "Non-optimal result"
            assert math.isclose(sum(e.length for e in result["edges"]), expected, abs_tol=1e-6)
            for u, v, edge in zip(result["nodes"], result["nodes"][1:], result["edges"]):
                assert edge.to == v and edge in graph.adjacency[u], "Nonexistent road edge"
            for u, edges in graph.adjacency.items():
                for edge in edges:
                    assert metres(graph.nodes[u], graph.nodes[goal]) <= edge.length+metres(graph.nodes[edge.to], graph.nodes[goal])+1e-6
            reachable += 1
    nodes = [dict(type="node", id=i, lat=30.05, lon=31.34+i*.001) for i in (1, 2, 3)]
    one_way = {"elements": nodes+[dict(type="way", id=10, nodes=[1, 2, 3],
        tags={"highway": "residential", "oneway": "yes"})]}
    graph = build_graph(one_way)
    assert astar(graph, 1, 3)["nodes"] == [1, 2, 3]
    try:
        astar(graph, 3, 1)
    except RoutingError:
        pass
    else:
        raise AssertionError("Wrong-way route")
    assert astar(graph, 2, 2)["distance_m"] == 0
    print(f"PASS: {reachable+unreachable} A*/Dijkstra cases ({reachable} reachable, {unreachable} unreachable).")
    print("PASS: optimal costs, valid directed edges, heuristic consistency, one-way and start=goal.")
    verify_alternative_routes()
    print("PASS: three distinct A*-based alternative routes are returned in shortest-first order.")
    verify_route_directions()
    print("PASS: street directions merge same-street edges and their step distances sum to route distance.")
    print("Synthetic tests verify the algorithm/model; they do not certify live OSM completeness or real driving legality.")


if __name__ == "__main__":
    run()
