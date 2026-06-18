from gltest import get_contract_factory
from gltest.assertions import tx_execution_succeeded


def test_carousel_ring_consensus():
    factory = get_contract_factory("Carousel")
    contract = factory.deploy(args=[])  # deployer becomes owner

    # Post three offers that form a clearly-satisfying closed ring:
    #   A HAS a road bike, WANTS a film camera
    #   B HAS a film camera, WANTS a mountain tent
    #   C HAS a mountain tent, WANTS a road bike
    # Cycle: A.have -> B.want, B.have -> C.want, C.have -> A.want.
    rc_a = contract.post_offer(
        args=["A vintage steel road bike, fully serviced", "A 35mm film camera in working order"]
    ).transact()
    assert tx_execution_succeeded(rc_a)

    rc_b = contract.post_offer(
        args=["A 35mm film camera with two lenses", "A four-season mountain tent"]
    ).transact()
    assert tx_execution_succeeded(rc_b)

    rc_c = contract.post_offer(
        args=["A four-season mountain tent, barely used", "A vintage steel road bike"]
    ).transact()
    assert tx_execution_succeeded(rc_c)

    posts = contract.get_posts(args=[0]).call()
    assert len(posts) == 3
    for p in posts:
        assert p["status"] == "OPEN"
    ids = [p["id"] for p in posts]
    assert set(ids) == {"post-0", "post-1", "post-2"}

    # Open-posts view should also surface all three while none are sealed.
    open_posts = contract.get_open_posts(args=[0]).call()
    assert len(open_posts) == 3

    # The AI consensus write: the Broker weighs the closed ring.
    rc_swap = contract.propose_swap(args=[["post-0", "post-1", "post-2"]]).transact()
    assert tx_execution_succeeded(rc_swap)

    stats = contract.get_stats(args=[]).call()
    assert int(stats["posts"]) == 3

    swaps = contract.get_swaps(args=[0]).call()
    # A clearly-satisfying ring should clear SAT_BAR (70) and seal a swap.
    if int(stats["swaps"]) >= 1:
        assert len(swaps) >= 1
        sealed = swaps[0]
        assert set(sealed["post_ids"]) == {"post-0", "post-1", "post-2"}
        sat = int(sealed["satisfaction"])
        assert 0 <= sat <= 100
        assert sat >= 70
        assert isinstance(sealed["legs"], list) and len(sealed["legs"]) == 3
        for leg in sealed["legs"]:
            assert "from" in leg and "to" in leg and "note" in leg
        # Every post in the loop must be sealed MATCHED at once.
        matched = contract.get_posts(args=[0]).call()
        for p in matched:
            assert p["status"] == "MATCHED"
        # And no OPEN posts should remain.
        assert len(contract.get_open_posts(args=[0]).call()) == 0
        assert int(stats["open"]) == 0
    else:
        # A rejected outcome is also valid: posts remain OPEN, no swap sealed.
        still_open = contract.get_posts(args=[0]).call()
        for p in still_open:
            assert p["status"] == "OPEN"
        assert int(stats["open"]) == 3


def test_carousel_guards():
    factory = get_contract_factory("Carousel")
    contract = factory.deploy(args=[])

    pid = contract.post_offer(args=["A spare guitar amp", "A pair of studio monitors"]).transact()
    assert tx_execution_succeeded(pid)

    # A ring needs 2 or 3 distinct, existing, OPEN posts. A single post fails.
    rc = contract.propose_swap(args=[["post-0"]]).transact()
    assert not tx_execution_succeeded(rc)
