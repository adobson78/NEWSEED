async function createOrderCallback() {
  const courseId = document.getElementById("course-id").value;
  const courseTitle = document.getElementById("course-title").value;

  // Rich cart data you can extend later (coupon, attribution, notes, etc.)
  const cart = [
    {
      id: courseId,
      quantity: 1,
      title: courseTitle,          // informational only
      source: "course-page",       // informational only
      notes: ""                    // informational only
    }
  ];

  const cartMeta = {
    // Example fields:
    coupon: null,
    utm: {
      source: new URLSearchParams(location.search).get("utm_source"),
      campaign: new URLSearchParams(location.search).get("utm_campaign")
    },
    page: location.pathname
  };

  const response = await fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cart, cartMeta })
  });

  const orderData = await response.json();
  if (orderData.id) return orderData.id;

  const errorDetail = orderData?.details?.[0];
  const errorMessage = errorDetail
    ? `${errorDetail.issue} ${errorDetail.description} (${orderData.debug_id})`
    : JSON.stringify(orderData);

  throw new Error(errorMessage);
}
