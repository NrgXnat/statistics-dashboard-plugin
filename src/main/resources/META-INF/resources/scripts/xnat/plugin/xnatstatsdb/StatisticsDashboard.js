var XNAT = getObject(XNAT || {});
XNAT.app = getObject(XNAT.app || {});
XNAT.app.displayNames = getObject(XNAT.app.displayNames || {});
XNAT.app.displayNames.plural = getObject(XNAT.app.displayNames.plural || {});
XNAT.plugin = getObject(XNAT.plugin || {});
XNAT.plugin.SDB = getObject(XNAT.plugin.SDB || {});

console.log('XnatStatisticsDashboard.js');

(function (factory) {
    if (typeof define === 'function' && define.amd) {
        define(factory);
    } else if (typeof exports === 'object') {
        module.exports = factory();
    } else {
        return factory();
    }
}(function () {
   XNAT.plugin.SDB.columns=[];
   XNAT.plugin.SDB.columnsForStats=[];
   XNAT.plugin.SDB.rows=[];
   var tableId = 'xnat-table';
   var innerPanelSize="320px";

   XNAT.plugin.SDB.launchTable = getObject(XNAT.plugin.SDB.launchTable || {});

       XNAT.plugin.SDB.toggleSearchDisplayClick=function($divToToggle, $toggleBtn, $downloadBtn) {
             $divToToggle.toggle();
             if($divToToggle.css('display') === 'none'){
                $toggleBtn.text('Show Results');
                $downloadBtn.attr('disabled', 'disabled');
             } else {
                $toggleBtn.text('Hide Results');
                $downloadBtn.removeAttr('disabled');
             }
       }

       XNAT.plugin.SDB.exportTableToCSV=function($table, filename) {
           //https://stackoverflow.com/questions/7161113/how-do-i-export-html-table-data-as-csv-file
           var $rows = $table.find('tr:not(#xnat-table-header-row2):not(:hidden)'),

               // Temporary delimiter characters unlikely to be typed by keyboard
               // This is to avoid accidentally splitting the actual contents
               tmpColDelim = String.fromCharCode(11), // vertical tab character
               tmpRowDelim = String.fromCharCode(0), // null character

               // actual delimiter characters for CSV format
               colDelim = '","',
               rowDelim = '"\r\n"',

               // Grab text from table into CSV formatted string
               csv = '"' + $rows.map(function (i, row) {
                   var $row = $(row), $cols = $row.find('td:not(.element-selector):not(:hidden),' +
                       'th:not(.toggle-all):not(:hidden)');

                   return $cols.map(function (j, col) {
                       var $col = $(col), text = $col.text();

                       return text.replace(/ +/, '').replace(/"/g, '""'); // escape double quotes, whitespace

                   }).get().join(tmpColDelim);

               }).get().join(tmpRowDelim)
                   .split(tmpRowDelim).join(rowDelim)
                   .split(tmpColDelim).join(colDelim) + '"';

           // Data URI
           var blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});

           if (window.navigator.msSaveBlob) { // IE 10+
               window.navigator.msSaveOrOpenBlob(blob, filename);
           } else {
               // DOESNT WORK ON FIREFOX within XNAT, does seem to work in FF from other sites
               // Used to "hijack" this links's href, but then couldn't revoke object URL
               // so now we use a button and create a link
               //$(this).attr({'download': filename, 'href': csvData});
               //$(this).attr({'download': filename, 'href', URL.createObjectURL(blob)});
               var a = document.createElement('a');
               var objUrl = URL.createObjectURL(blob);
               a.style.display = 'none';
               a.href = objUrl;
               a.setAttribute('download', filename);
               if (typeof a.download === 'undefined') {
                   a.setAttribute('target', '_blank');
               }
               document.body.appendChild(a);
               a.click();
               document.body.removeChild(a);

               setTimeout(function () {
                   // For Firefox it is necessary to delay revoking the ObjectURL
                   window.URL.revokeObjectURL(objUrl);
               }, 100);
           }
       }


   XNAT.plugin.SDB.launchTable.init = function (reload) {
     var waitDialog = XNAT.ui.dialog.static.wait('Loading processing data...');
     $dataRows = [];
     $container = $('#primary_table');
     var xml = $('#xss').val();
      XNAT.xhr.post({
                 url: XNAT.url.csrfUrl('REST/search?format=json'),
                 data: xml,
                 success: function (responseData) {
                    var dataType;
                    XNAT.plugin.SDB.dataType = dataType = responseData.ResultSet.rootElementName;
                    $('span#filter_display').text(XNAT.app.displayNames.plural[dataType]);
                    var divContent = '<div class="data-table-titlerow">';
                    divContent += '	<div class="data-table-wrapper" id="div-' + tableId + '-header">';
                    divContent += '	       <table id="' + tableId + '" class="clean fixed-header scrollable-table" style="width: auto;">';
                    divContent += '	            <thead>												';
                    divContent += '		            <tr id="xnat-table-header-row1">								';
                    divContent += '		            </tr>															';
                    divContent += '	            </thead>																';
                    divContent += '	            <tbody id="xnat-table-datarows-tbody" style="height: 500px;">									';
                    divContent += '             </tbody>																';
                    divContent += '	        </table>																';
                    divContent += '	</div>																		';
                    $container.append(divContent);


                     $.each(responseData.ResultSet.Columns, function (i, col) {
                            var header, label;
                            header = label = col.header;
                            if (!header) {
                                return;
                            }
                            XNAT.plugin.SDB.columns.push(col);
                            if (col.type !== "float" && col.type !== "integer" && col.type !== "decimal") {
                                return;
                            }
                            XNAT.plugin.SDB.columnsForStats.push(col);
                     });
                     XNAT.plugin.SDB.statisticsManager.render();
                     var rows = responseData.ResultSet.Result;
                     $(rows).each(function(i,row) {
                       var includeRow = false;
                       XNAT.plugin.SDB.rows.push(row);
                       var rowDataWithColumns = '<tr valign="top" id="element-row-' + i + '">';
                       $(XNAT.plugin.SDB.columns).each(function(i,col){
                               rowDataWithColumns += '<td class="' + col.header + '">';
                               rowDataWithColumns += row[col.key];
                               rowDataWithColumns += '</td>';
                       });
                       rowDataWithColumns += '</tr>';
		               $('tbody#xnat-table-datarows-tbody').append(rowDataWithColumns);
		               //Start with a hidden table rows
                     });
		             $('tbody#xnat-table-datarows-tbody').css("display", "none");

                      // Row counts
                     var nres = rows.length.toString();
                     var $count = $('<div class="counts">Showing <span id="table-visible-count">' +
                         nres + '</span> of <span id="table-overall-count">' + nres + '</span> elements</div>');
                     $('table#' + tableId).after($count);

                 },
                 complete: function () {
                    waitDialog.close();
                 }
      });
   }
}));


XNAT.plugin.SDB.statisticsManager = new function (){
	this.panelSize="180px";
	this.innerPanelSize="160px";
	this.innerPanelHeight="150px";
	this.graphSize="310px";
	this.computedStats=[];
	this.errorBarChart;

	this.createErrorBarChart=function() {
	    if (XNAT.plugin.SDB.statisticsManager.computedStats.length === 0) {
	        XNAT.dialog.alert('Please select data to create the Error bar by generating statistics');
            return;
	    }

	    //X_Axis label, Y_Axis labels
        var X_AXIS = 'Buckets';
        var Y_AXIS = 'Values';
        let labelContent = spawn('div.panel', [
                    spawn('label','Label for X-Axis:'),
                    spawn('input', { type: 'text', id: 'xaxisLabel' }),
                    spawn('br.clear'),
                    spawn('br.clear'),
                    spawn('label','Label for Y-Axis:'),
                    spawn('input', { type: 'text', id: 'yaxisLabel' })
                    ]);

        var modal = {
            title: 'Assign labels for X and Y axis',
            content: labelContent,
            width: 550,
            scroll: true,
            buttons: [{
                label: 'Create',
                isDefault: true,
                close: true,
                action: function(obj) {
                    X_AXIS = document.getElementById('xaxisLabel').value;
                    Y_AXIS = document.getElementById('yaxisLabel').value;
                    XNAT.plugin.SDB.statisticsManager.drawErrorBarChart(X_AXIS, Y_AXIS);
                }
            },
            {
                label: 'Cancel',
                isDefault: false,
                close: true
            }
            ]
        };
          XNAT.ui.dialog.open(modal);
     }

	this.drawErrorBarChart=function(X_AXIS, Y_AXIS) {
        //Build data to create chart
        var data = [];
        var BUCKET = 'bucket';
        XNAT.plugin.SDB.statisticsManager.computedStats.forEach((stats) => {
            var row = {};
            row[BUCKET] = stats['display'];
            row['mean'] = stats['mean'];
            row['stdDeviation'] = stats['stdDeviation'];
            data.push(row);
        });
        var SERIES = [{column: 'mean',name: 'Mean',color: '#cc9999',errorColumn: 'stdDeviation'}];
        var SHOW_GRID = true;
        var SHOW_LEGEND = true;
        var HORIZONTAL = false;
        var TITLE = "Error Bar Chart";
        var STACKED = false;

        var datasets = SERIES.map(function(el) {
                                    return {
                                      label: el.name,
                                      labelDirty: el.column,
                                      backgroundColor: el.color,
                                      errorColumn: el.errorColumn,
                                      data: [],
                                      errorBars: {}
                                    }
                                  });
         data.map(function(row) {
                        datasets.map(function(d) {
                          d.data.push(row[d.labelDirty])
                          d.errorBars[row[BUCKET]] = {
                            plus: parseFloat(row[d.errorColumn]),
                            minus: 0-parseFloat(row[d.errorColumn])
                          }
                        })
                      });
        var barChartData = {labels: data.map(function(el) { return el[BUCKET] }),datasets: datasets};
        var ctx = document.getElementById('summaryChart').getContext('2d');
        function chartLoaded() {
            document.getElementById("downloadChart").addEventListener('click', function(){
              var url_base64jp = document.getElementById("summaryChart").toDataURL("image/jpg");
              var a =  document.getElementById("downloadChart");
              a.href = url_base64jp;
            });
        }


        XNAT.plugin.SDB.statisticsManager.errorBarChart = new Chart(ctx, {
                type: HORIZONTAL ? 'horizontalBar' : 'bar',
                data: barChartData,

                options: {
                  bezierCurve : false,
                  animation: {onComplete: chartLoaded},
                  title: {
                    display: true,
                    text: TITLE,
                    fontSize: 14,
                  },
                  legend: {
                    display: SHOW_LEGEND,
                    onClick: null,
                  },
                  scales: {
                    xAxes: [{
                      stacked: STACKED,
                      scaleLabel: {
                        display: X_AXIS !== '',
                        labelString: X_AXIS
                      },
                      gridLines: {
                        display: SHOW_GRID,
                      },
                      ticks: {
                            beginAtZero: true,
                            callback: function(value, index, values) {
                                            return value.toLocaleString();
                            }
                      }
        }],
                    yAxes: [{
                      stacked: STACKED,
                      beginAtZero: true,
                      scaleLabel: {
                        display: Y_AXIS !== '',
                        labelString: Y_AXIS
                      },
                      gridLines: {
                        display: SHOW_GRID,
                      },
                      ticks: {
                        beginAtZero: true,
                         callback: function(value, index, values) {
                                        return value.toLocaleString();
                                      }
                      }
                    }]
                  },
                  tooltips: {
                    displayColors: false,
                    callbacks: {
                      label: function(tooltipItem, all) {
                        return all.datasets[tooltipItem.datasetIndex].label
                          + ': ' + tooltipItem.yLabel.toLocaleString()
                          + (all.datasets[tooltipItem.datasetIndex].errorBars[tooltipItem.label].plus ? ' ± ' + all.datasets[tooltipItem.datasetIndex].errorBars[tooltipItem.label].plus.toLocaleString() : '');
                      }
                    }
                  },
                  plugins: {
                    chartJsPluginErrorBars: {
                      color: 'black',
                    },
                    customCanvasBackgroundColor: {
                      color: 'white',
                    }
                  }
                }
              });
	}

	this.render=function(){
		$("#quick-filters").empty();
		$('#quick-filters')
		    .append($("<option></option>")
				.attr("value", "")
				.text("SELECT")); 

		$(XNAT.plugin.SDB.columnsForStats).each(function(i, col){
			$('#quick-filters')
				 .append($("<option></option>")
					.attr("value", col.key)
					.text(col.header));
		});
		$(XNAT.plugin.SDB.columns).each(function(i, col){
           $('tr#xnat-table-header-row1').append($('<th class="left sort ' + col.header +
                              '" style="word-wrap:break-word;">' + col.header + '<i class="arrows">&nbsp;</i></th>'));

		});
	}

	this.roundToN=function(number, n) {
	  try {
         return parseFloat(number.toFixed(n));
	  } catch(err) {
	    return number;
	  }
    }

    this.hide=function(fieldid){
    		for(var rwfhI=0;rwfhI<XNAT.plugin.SDB.statisticsManager.computedStats.length;rwfhI++){
    			var field = XNAT.plugin.SDB.statisticsManager.computedStats[rwfhI];
    			if(field.key==fieldid){
    				XNAT.plugin.SDB.statisticsManager.computedStats.splice(rwfhI,1);
    				break;
    			}
    		}
    }

    this.statsAlreadyComputed=function(fieldid){
    		for(var rwfhI=0;rwfhI<XNAT.plugin.SDB.statisticsManager.computedStats.length;rwfhI++){
    			var field = XNAT.plugin.SDB.statisticsManager.computedStats[rwfhI];
    			if(field.key==fieldid){
    			    return true;
    			}
    		}
    	return false;
    }


    this.removeFilterBox=function(fieldId){
    	XNAT.plugin.SDB.statisticsManager.hide(fieldId);
    	$("#"+fieldId+"_stats_p").remove();
    	XNAT.plugin.SDB.statisticsManager.errorBarChart.destroy();
    }

	this.displayStats=function(){
	    var precision = 5;
	    var selectedField = $('#quick-filters').find(':selected');
	    var selectedFieldKey = selectedField.val();
	    if (selectedFieldKey==="" || XNAT.plugin.SDB.statisticsManager.statsAlreadyComputed(selectedFieldKey)) {
	        return;
	    }
	    var selectedFieldHeader = selectedField.text();
	    var panelId = selectedFieldKey + "_stats";
	    var fieldValues = [];
	    var computedStatsForSelection = {key: selectedFieldKey, display: selectedFieldHeader};
	    $(XNAT.plugin.SDB.rows).each(function(i,row){
            if (row[selectedFieldKey] !== "") {
                fieldValues.push(Number(row[selectedFieldKey]));
            }
        });
        $("#dashboard_filters").append("<div class='dashboardPanel' id='" + panelId + "_p' style='width:"+ this.panelSize + "'><h1>" + selectedFieldHeader + " <img src='" + serverRoot + "/images/close.jpg' style='float:right;margin-right:20px' class='closePanel'  data-fieldid='" + selectedFieldKey + "'/></h1><div id='" + panelId + "' class='panelGroup' style='height:"+ this.innerPanelHeight +";width:"+ this.innerPanelSize + "'></div></div>");
        var panel=$('#' + panelId);
        panel.innerHTML="";
        var mean = XNAT.plugin.SDB.statisticsManager.roundToN(ss.mean(fieldValues),precision);
        computedStatsForSelection['totalRecords'] = fieldValues.length;
        computedStatsForSelection['mean'] = mean;
        computedStatsForSelection['median'] = XNAT.plugin.SDB.statisticsManager.roundToN(ss.median(fieldValues),precision);
        computedStatsForSelection['variance'] = XNAT.plugin.SDB.statisticsManager.roundToN(ss.variance(fieldValues, mean),precision);
        computedStatsForSelection['stdDeviation'] = XNAT.plugin.SDB.statisticsManager.roundToN(ss.standardDeviation(fieldValues),precision);

        var ul=panel.append('<ul></ul>');
        var li=ul.append('<li>Total non-empty records: ' + computedStatsForSelection['totalRecords'] +'</li>');
        li=ul.append('<li>Mean: ' + computedStatsForSelection['mean']  +'</li>');
        li=ul.append('<li>Median: ' + computedStatsForSelection['median']  +'</li>');
        li=ul.append('<li>Variance: ' + computedStatsForSelection['variance']  +'</li>');
        li=ul.append('<li>Std Deviation: ' + computedStatsForSelection['stdDeviation']  +'</li>');
        this.computedStats.push(computedStatsForSelection);
        $(".closePanel").click(function(e1, e2){
        	XNAT.plugin.SDB.statisticsManager.removeFilterBox(e1.target.attributes["data-fieldid"].value);
        });
    }

}

//get the ball rolling
XNAT.plugin.SDB.launchTable.init();

